package api

import (
	"bufio"
	"context"
	"fmt"
	"math"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"go.uber.org/zap"

	"taskai/apm"
	"taskai/internal/auth"
)

// contextKey is a custom type for context keys to avoid collisions
type contextKey string

const (
	// UserIDKey is the context key for user ID
	UserIDKey contextKey = "user_id"
	// UserEmailKey is the context key for user email
	UserEmailKey contextKey = "user_email"
	// AgentNameKey is the context key for AI agent name (from X-Agent-Name header)
	AgentNameKey contextKey = "agent_name"
	// ApiKeyIDKey is the context key for the API key ID (set when auth is via ApiKey)
	ApiKeyIDKey contextKey = "api_key_id"
)

// JWTAuth middleware validates JWT tokens or API keys from Authorization header
func (s *Server) JWTAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Extract token from Authorization header
		authHeader := r.Header.Get("Authorization")
		if authHeader == "" {
			respondError(w, http.StatusUnauthorized, "missing authorization header", "unauthorized")
			return
		}

		// Check for Bearer token format
		parts := strings.SplitN(authHeader, " ", 2)
		if len(parts) != 2 {
			respondError(w, http.StatusUnauthorized, "invalid authorization header format", "unauthorized")
			return
		}

		authType := parts[0]
		credential := parts[1]

		var userID int64
		var email string
		var err error

		switch authType {
		case "Bearer":
			// JWT token authentication
			claims, jwtErr := auth.ValidateToken(credential, s.config.JWTSecret)
			if jwtErr != nil {
				s.logger.Warn("Token validation failed", zap.Error(jwtErr))
				respondError(w, http.StatusUnauthorized, "invalid or expired token", "unauthorized")
				return
			}
			userID = claims.UserID
			email = claims.Email

			// Reject tokens for soft-deleted or SSO-disabled users; fail closed if the check fails
			if deleted, err := s.db.IsUserDeleted(r.Context(), userID); err != nil || deleted {
				respondError(w, http.StatusUnauthorized, "invalid or expired token", "unauthorized")
				return
			}

		case "ApiKey":
			// API key authentication
			var apiKeyID int64
			userID, email, apiKeyID, err = s.db.GetUserByAPIKey(r.Context(), credential)
			if err != nil {
				s.logger.Warn("API key validation failed", zap.Error(err))
				respondError(w, http.StatusUnauthorized, "invalid or expired API key", "unauthorized")
				return
			}
			if blocked, err := s.db.IsUserDeleted(r.Context(), userID); err != nil || blocked {
				respondError(w, http.StatusUnauthorized, "invalid or expired API key", "unauthorized")
				return
			}
			// Store API key ID in context for analytics tracking
			r = r.WithContext(context.WithValue(r.Context(), ApiKeyIDKey, apiKeyID))

		default:
			respondError(w, http.StatusUnauthorized, "unsupported authorization type", "unauthorized")
			return
		}

		// Add user info to request context
		ctx := context.WithValue(r.Context(), UserIDKey, userID)
		ctx = context.WithValue(ctx, UserEmailKey, email)

		// Extract optional X-Agent-Name header for AI agent attribution
		if agentName := strings.TrimSpace(r.Header.Get("X-Agent-Name")); agentName != "" {
			if len(agentName) > 100 {
				agentName = agentName[:100]
			}
			ctx = context.WithValue(ctx, AgentNameKey, agentName)
		}

		// Continue to next handler
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// ZapLogger returns a middleware that logs HTTP requests using the provided zap logger.
func ZapLogger(logger *zap.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()

			// Wrap response writer to capture status code
			wrapped := &responseWriter{ResponseWriter: w, statusCode: http.StatusOK}

			next.ServeHTTP(wrapped, r)

			fields := []zap.Field{
				zap.String("method", r.Method),
				zap.String("path", r.URL.Path),
				zap.Int("status", wrapped.statusCode),
				zap.Duration("duration", time.Since(start)),
			}
			// Inject dd.trace_id and dd.span_id for Datadog log-trace correlation.
			fields = append(fields, apm.FieldsFromContext(r.Context())...)
			logger.Info("HTTP request", fields...)
		})
	}
}

// responseWriter wraps http.ResponseWriter to capture status code
type responseWriter struct {
	http.ResponseWriter
	statusCode int
}

func (rw *responseWriter) WriteHeader(code int) {
	rw.statusCode = code
	rw.ResponseWriter.WriteHeader(code)
}

// Hijack implements http.Hijacker so WebSocket upgrades work through this wrapper.
func (rw *responseWriter) Hijack() (net.Conn, *bufio.ReadWriter, error) {
	h, ok := rw.ResponseWriter.(http.Hijacker)
	if !ok {
		return nil, nil, fmt.Errorf("underlying ResponseWriter does not implement http.Hijacker")
	}
	return h.Hijack()
}

// Flush implements http.Flusher so SSE (Server-Sent Events) works through this wrapper.
func (rw *responseWriter) Flush() {
	if f, ok := rw.ResponseWriter.(http.Flusher); ok {
		f.Flush()
	}
}

// Unwrap returns the underlying ResponseWriter for http.NewResponseController compatibility.
func (rw *responseWriter) Unwrap() http.ResponseWriter {
	return rw.ResponseWriter
}

// GetUserID extracts user ID from request context
func GetUserID(r *http.Request) (int64, bool) {
	userID, ok := r.Context().Value(UserIDKey).(int64)
	return userID, ok
}

// GetUserEmail extracts user email from request context
func GetUserEmail(r *http.Request) (string, bool) {
	email, ok := r.Context().Value(UserEmailKey).(string)
	return email, ok
}

// GetAgentName extracts the AI agent name from request context (set via X-Agent-Name header).
// Returns nil if no agent name was provided (i.e. request is from a human).
func GetAgentName(r *http.Request) *string {
	name, ok := r.Context().Value(AgentNameKey).(string)
	if !ok || name == "" {
		return nil
	}
	return &name
}

// tokenBucket implements a simple token bucket rate limiter
type tokenBucket struct {
	tokens      float64
	capacity    float64
	refillRate  float64
	lastRefill  time.Time
	mu          sync.Mutex
}

func newTokenBucket(capacity, refillRate float64) *tokenBucket {
	return &tokenBucket{
		tokens:     capacity,
		capacity:   capacity,
		refillRate: refillRate,
		lastRefill: time.Now(),
	}
}

func (tb *tokenBucket) allow() bool {
	tb.mu.Lock()
	defer tb.mu.Unlock()

	now := time.Now()
	elapsed := now.Sub(tb.lastRefill).Seconds()

	// Refill tokens based on elapsed time
	tb.tokens += elapsed * tb.refillRate
	if tb.tokens > tb.capacity {
		tb.tokens = tb.capacity
	}
	tb.lastRefill = now

	// Check if we have tokens available
	if tb.tokens >= 1.0 {
		tb.tokens -= 1.0
		return true
	}

	return false
}

// rateLimiter manages rate limits for different endpoints
type rateLimiter struct {
	buckets map[string]*tokenBucket
	mu      sync.RWMutex
}

func newRateLimiter() *rateLimiter {
	return &rateLimiter{
		buckets: make(map[string]*tokenBucket),
	}
}

func (rl *rateLimiter) getBucket(key string, capacity, refillRate float64) *tokenBucket {
	rl.mu.RLock()
	bucket, exists := rl.buckets[key]
	rl.mu.RUnlock()

	if exists {
		return bucket
	}

	// Create new bucket
	rl.mu.Lock()
	defer rl.mu.Unlock()

	// Double-check after acquiring write lock
	bucket, exists = rl.buckets[key]
	if exists {
		return bucket
	}

	bucket = newTokenBucket(capacity, refillRate)
	rl.buckets[key] = bucket
	return bucket
}

// clientIP is the key for per-IP limits: X-Real-IP, else the connection's host without the port. The API ports
// are not reachable from outside (host firewall) and nginx always sets X-Real-IP (from Cloudflare's
// CF-Connecting-IP), so it is trusted. X-Forwarded-For is not: a client can put any value first in it.
func clientIP(r *http.Request) string {
	if realIP := strings.TrimSpace(r.Header.Get("X-Real-IP")); realIP != "" {
		return realIP
	}
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return host
	}
	return r.RemoteAddr
}

// refund gives back one token, up to capacity.
func (tb *tokenBucket) refund() {
	tb.mu.Lock()
	defer tb.mu.Unlock()
	tb.tokens = math.Min(tb.capacity, tb.tokens+1)
}

type authBucketKey struct{}

// AuthFailureLimit wraps auth (JWTAuth) with a per-IP budget of failed authentications. Every request takes a
// token before its credentials are checked, so concurrent guesses cannot all pass, and gets it back as soon as
// authentication succeeds. An IP without tokens gets 429 with Retry-After. Use one returned middleware for every
// route group, so the groups share one budget.
func AuthFailureLimit(failuresPerMinute int, auth func(http.Handler) http.Handler) func(http.Handler) http.Handler {
	if failuresPerMinute < 1 {
		failuresPerMinute = 100
	}
	limiter := newRateLimiter()
	capacity := float64(failuresPerMinute)
	refillRate := capacity / 60.0
	retryAfter := strconv.Itoa(int(math.Ceil(1 / refillRate)))
	return func(next http.Handler) http.Handler {
		authed := auth(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if bucket, ok := r.Context().Value(authBucketKey{}).(*tokenBucket); ok {
				bucket.refund()
			}
			next.ServeHTTP(w, r)
		}))
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			bucket := limiter.getBucket(clientIP(r), capacity, refillRate)
			if !bucket.allow() {
				w.Header().Set("Retry-After", retryAfter)
				respondError(w, http.StatusTooManyRequests, "too many failed authentication attempts", "rate_limit_exceeded")
				return
			}
			authed.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), authBucketKey{}, bucket)))
		})
	}
}

// RateLimitMiddleware creates a rate limiting middleware
func RateLimitMiddleware(requestsPerMinute int) func(http.Handler) http.Handler {
	limiter := newRateLimiter()
	capacity := float64(requestsPerMinute)
	refillRate := capacity / 60.0 // tokens per second

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			bucket := limiter.getBucket(clientIP(r), capacity, refillRate)
			if !bucket.allow() {
				respondError(w, http.StatusTooManyRequests, "rate limit exceeded", "rate_limit_exceeded")
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

// GetApiKeyID extracts API key ID from request context (0 if not via API key)
func GetApiKeyID(r *http.Request) int64 {
	id, _ := r.Context().Value(ApiKeyIDKey).(int64)
	return id
}

// APIRequestLogger returns a middleware that logs authenticated API requests to the database.
// Must be placed after JWTAuth in the middleware chain.
func (s *Server) APIRequestLogger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		wrapped := &responseWriter{ResponseWriter: w, statusCode: http.StatusOK}

		next.ServeHTTP(wrapped, r)

		// Skip logging for the page-view beacon itself to avoid noise
		if r.URL.Path == "/api/analytics/page-views" {
			return
		}

		userID, ok := r.Context().Value(UserIDKey).(int64)
		if !ok || userID == 0 {
			return // No authenticated user, skip
		}

		apiKeyID := GetApiKeyID(r)
		agentName := GetAgentName(r)
		ip := getClientIP(r)
		durationMs := int(time.Since(start).Milliseconds())

		go func() {
			bgCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()

			var agentNameVal *string
			if agentName != nil {
				agentNameVal = agentName
			}

			var apiKeyIDVal *int64
			if apiKeyID > 0 {
				apiKeyIDVal = &apiKeyID
			}

			_, err := s.db.ExecContext(bgCtx, `
				INSERT INTO api_request_log (user_id, api_key_id, method, path, status_code, duration_ms, agent_name, ip_address)
				VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
			`, userID, apiKeyIDVal, r.Method, r.URL.Path, wrapped.statusCode, durationMs, agentNameVal, ip)
			if err != nil {
				s.logger.Error("Failed to log API request", zap.Error(err))
			}
		}()
	})
}

// BodyLimit caps request bodies at 1 MiB, and a sync object PUT at syncMaxObject.
func BodyLimit(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		limit := int64(1 << 20)
		if r.Method == http.MethodPut && strings.HasPrefix(r.URL.Path, "/api/sync/objects/") {
			limit = syncMaxObject
		}
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		next.ServeHTTP(w, r)
	})
}

// UserRateLimitMiddleware gives each authenticated user its own token bucket (run it after JWTAuth). A refused
// request gets 429 with Retry-After. A limit below 1 means the default, 600 per minute.
func UserRateLimitMiddleware(requestsPerMinute int) func(http.Handler) http.Handler {
	if requestsPerMinute < 1 {
		requestsPerMinute = 600
	}
	limiter := newRateLimiter()
	capacity := float64(requestsPerMinute)
	refillRate := capacity / 60.0
	retryAfter := strconv.Itoa(int(math.Ceil(1 / refillRate)))
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			userID, ok := GetUserID(r)
			if !ok {
				respondError(w, http.StatusUnauthorized, "unauthorized", "unauthorized")
				return
			}
			if !limiter.getBucket(strconv.FormatInt(userID, 10), capacity, refillRate).allow() {
				w.Header().Set("Retry-After", retryAfter)
				respondError(w, http.StatusTooManyRequests, "rate limit exceeded", "rate_limit_exceeded")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
