package config

import (
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds application configuration
type Config struct {
	// Server
	Port string
	Env  string

	// Database
	DBDriver       string // "sqlite" or "postgres"
	DBPath         string // For SQLite
	DBDSN          string // For Postgres
	MigrationsPath string

	// JWT
	JWTSecret      string
	JWTExpiryHours int

	// CORS
	CORSAllowedOrigins []string

	// Rate Limiting
	RateLimitRequests       int
	RateLimitWindowMinutes  int

	// Sync objects: per-user byte quota (SYNC_QUOTA_BYTES); 0 means the default, 1 GiB
	SyncQuotaBytes int64
	// Sync objects: requests per minute per user (SYNC_RATE_LIMIT_REQUESTS), separate from the per-IP limit
	SyncRateLimitRequests int

	// Logging
	LogLevel       string
	EnableSQLLog   bool

	// Profiling
	EnablePprof    bool

	// Database
	DBQueryTimeout time.Duration

	// Yjs Processor
	YJSProcessorURL string

	// GitHub OAuth (repo integration)
	GitHubClientID     string
	GitHubClientSecret string
	AppURL             string

	// OAuth Login (Google + GitHub login, separate from repo integration)
	GoogleClientID          string
	GoogleClientSecret      string
	LoginGitHubClientID     string
	LoginGitHubClientSecret string
	OAuthStateSecret        string
	OAuthSuccessURL         string
	OAuthErrorURL           string

	// Company SSO (AI Agent Lens identity provider); empty SSOIssuer disables it.
	SSOIssuer         string
	SSOClientID       string
	SSOClientSecret   string
	SSOTeamID         int64
	SSOEmailDomain    string
	SSOAdminGroup     string
	SSOPictureOrigin  string
	SSODirectoryToken string // read-only identity provider API token for the 5-minute role sync

	// Backup (Google Drive) — reuses GOOGLE_CLIENT_ID/SECRET from OAuth login
	BackupEncryptionKey string // 64-char hex-encoded 32-byte AES key

	// Embeddings (Ollama) — empty URL disables embeddings (graceful degradation)
	OllamaURL      string
	// MemoryStrength stages memory strength and belief (docs/research/memory-strength.md): "off" (default),
	// "collect" (feedback, signals and similar-on-write; search stays flat) or "on" (also re-ranked search).
	MemoryStrength string
	EmbeddingModel string

	// Blog sync (pulls posts from anshumanbiswas.com, serves at /blog/)
	BlogSyncSourceURL string
	BlogSyncTag       string
	BlogPostsDir      string
	BlogSyncInterval  string // duration string, e.g. "24h"; "0" or "" disables
}

// Load reads configuration from environment variables
func Load() *Config {
	dbDriver := getEnv("DB_DRIVER", "postgres")

	cfg := &Config{
		Port:                    getEnv("PORT", "8080"),
		Env:                     getEnv("ENV", "development"),
		DBDriver:                dbDriver,
		DBPath:                  getEnv("DB_PATH", "./data/taskai.db"),
		DBDSN:                   getEnv("DB_DSN", ""),
		MigrationsPath:          getEnv("MIGRATIONS_PATH", "./internal/db/migrations"),
		JWTSecret:               getEnv("JWT_SECRET", "change-this-to-a-secure-random-string-in-production"),
		JWTExpiryHours:          getEnvAsInt("JWT_EXPIRY_HOURS", 24),
		CORSAllowedOrigins:      getEnvAsSlice("CORS_ALLOWED_ORIGINS", []string{"http://localhost:5173", "http://localhost:3000"}),
		RateLimitRequests:       getEnvAsInt("RATE_LIMIT_REQUESTS", 100),
		RateLimitWindowMinutes:  getEnvAsInt("RATE_LIMIT_WINDOW_MINUTES", 15),
		SyncQuotaBytes:          int64(getEnvAsInt("SYNC_QUOTA_BYTES", 0)),
		SyncRateLimitRequests:   getEnvAsInt("SYNC_RATE_LIMIT_REQUESTS", 600),
		LogLevel:                getEnv("LOG_LEVEL", "info"),
		EnableSQLLog:            getEnv("ENV", "development") == "development" || getEnv("ENABLE_SQL_LOG", "false") == "true",
		EnablePprof:             getEnv("ENABLE_PPROF", "false") == "true",
		DBQueryTimeout:          time.Duration(getEnvAsInt("DB_QUERY_TIMEOUT_SECONDS", 5)) * time.Second,
		YJSProcessorURL:         getEnv("YJS_PROCESSOR_URL", "http://localhost:3001"),
		GitHubClientID:          getEnv("GITHUB_CLIENT_ID", ""),
		GitHubClientSecret:      getEnv("GITHUB_CLIENT_SECRET", ""),
		AppURL:                  getEnv("APP_URL", "http://localhost:5173"),
		GoogleClientID:          getEnv("GOOGLE_CLIENT_ID", ""),
		GoogleClientSecret:      getEnv("GOOGLE_CLIENT_SECRET", ""),
		LoginGitHubClientID:     getEnv("LOGIN_GITHUB_CLIENT_ID", ""),
		LoginGitHubClientSecret: getEnv("LOGIN_GITHUB_CLIENT_SECRET", ""),
		OAuthStateSecret:        getEnv("OAUTH_STATE_SECRET", ""),
		OAuthSuccessURL:         getEnv("OAUTH_SUCCESS_URL", "http://localhost:5173/oauth/callback"),
		OAuthErrorURL:           getEnv("OAUTH_ERROR_URL", "http://localhost:5173/login"),

		SSOIssuer:         getEnv("SSO_ISSUER", ""),
		SSOClientID:       getEnv("SSO_CLIENT_ID", ""),
		SSOClientSecret:   getEnv("SSO_CLIENT_SECRET", ""),
		SSOTeamID:         int64(getEnvAsInt("SSO_TEAM_ID", 0)),
		SSOEmailDomain:    getEnv("SSO_EMAIL_DOMAIN", "aiagentlens.com"),
		SSOAdminGroup:     getEnv("SSO_ADMIN_GROUP", "Company admins"),
		SSOPictureOrigin:  getEnv("SSO_PICTURE_ORIGIN", "https://hub.aiagentlens.com"),
		SSODirectoryToken: getEnv("SSO_DIRECTORY_TOKEN", ""),

		BackupEncryptionKey: getEnv("BACKUP_ENCRYPTION_KEY", ""),

		OllamaURL:      getEnv("OLLAMA_URL", ""),
		EmbeddingModel: getEnv("EMBEDDING_MODEL", "all-minilm:l6-v2"),
		MemoryStrength: getEnv("MEMORY_STRENGTH", "off"),

		BlogSyncSourceURL: getEnv("BLOG_SYNC_SOURCE_URL", "https://anshumanbiswas.com"),
		BlogSyncTag:       getEnv("BLOG_SYNC_TAG", "TaskAI"),
		BlogPostsDir:      getEnv("BLOG_POSTS_DIR", "/data/blog-posts"),
		BlogSyncInterval:  getEnv("BLOG_SYNC_INTERVAL", "24h"),
	}

	// Validate critical configuration
	if cfg.Env == "production" && cfg.JWTSecret == "change-this-to-a-secure-random-string-in-production" {
		logger := MustInitLogger(cfg.Env, cfg.LogLevel)
		logger.Fatal("JWT_SECRET must be set in production environment")
	}

	return cfg
}

// JWTExpiry returns the JWT expiry duration
func (c *Config) JWTExpiry() time.Duration {
	return time.Duration(c.JWTExpiryHours) * time.Hour
}

// getEnv reads an environment variable or returns a default value
func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

// getEnvAsInt reads an environment variable as int or returns a default value
func getEnvAsInt(key string, defaultValue int) int {
	valueStr := os.Getenv(key)
	if valueStr == "" {
		return defaultValue
	}
	value, err := strconv.Atoi(valueStr)
	if err != nil {
		// Silently use default - logger not available yet during config load
		return defaultValue
	}
	return value
}

// getEnvAsSlice reads an environment variable as comma-separated values
func getEnvAsSlice(key string, defaultValue []string) []string {
	valueStr := os.Getenv(key)
	if valueStr == "" {
		return defaultValue
	}

	var result []string
	for _, v := range strings.Split(valueStr, ",") {
		if trimmed := strings.TrimSpace(v); trimmed != "" {
			result = append(result, trimmed)
		}
	}

	if len(result) == 0 {
		return defaultValue
	}
	return result
}