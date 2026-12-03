package api

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"go.uber.org/zap"
	"golang.org/x/oauth2"

	"taskai/internal/auth"
	"taskai/internal/db"
)

const (
	ssoCookie   = "taskai_sso"
	ssoFlowLife = 5 * time.Minute
)

// SSOConfig enables company sign-in through the AI Agent Lens identity provider.
type SSOConfig struct {
	Issuer        string
	ClientID      string
	ClientSecret  string
	AppURL        string // public base URL, e.g. https://taskai.cc
	StateSecret   string // HMAC key for the short-lived flow cookie
	TeamID        int64  // company team that SSO users join
	EmailDomain   string // only this verified email domain may sign in
	AdminGroup    string // SSO group that maps to team admin
	PictureOrigin string // only pictures from this HTTPS origin and /avatars/ are kept
}

// SSO handles the company sign-in flow.
type SSO struct {
	cfg    SSOConfig
	server *Server
	client *http.Client

	mu       sync.Mutex
	oauth    *oauth2.Config
	verifier *oidc.IDTokenVerifier
}

type ssoFlow struct {
	State    string    `json:"s"`
	Nonce    string    `json:"n"`
	Verifier string    `json:"v"`
	Issued   time.Time `json:"t"`
	Next     string    `json:"x,omitempty"` // validated in-app path to return to
	Silent   bool      `json:"q,omitempty"` // prompt=none: no SSO session falls back to /login quietly
}

// safeNext keeps only an in-app path, so the SSO return cannot send a user to
// another site.
func safeNext(raw string) string {
	u, err := url.Parse(raw)
	if raw == "" || err != nil || u.IsAbs() || u.Host != "" || !strings.HasPrefix(raw, "/") || strings.HasPrefix(raw, "//") ||
		strings.ContainsAny(raw, "\\\r\n") || strings.HasPrefix(u.Path, "/api/") || strings.HasPrefix(u.Path, "/oauth/") || len(raw) > 1024 {
		return ""
	}
	return raw
}

// SafeNext is safeNext for callers outside this package.
func SafeNext(raw string) string { return safeNext(raw) }

// loginRedirect is the quiet fallback for a silent attempt: the normal login
// page, keeping where the user wanted to go.
func (h *SSO) loginRedirect(w http.ResponseWriter, r *http.Request, next string) {
	target := strings.TrimRight(h.cfg.AppURL, "/") + "/login"
	if next != "" {
		target += "?next=" + url.QueryEscape(next)
	}
	http.Redirect(w, r, target, http.StatusFound)
}

type ssoClaims struct {
	Email         string   `json:"email"`
	EmailVerified bool     `json:"email_verified"`
	Name          string   `json:"name"`
	Picture       string   `json:"picture"`
	Groups        []string `json:"groups"`
	Active        *bool    `json:"active"`
}

// NewSSO returns the handler; provider discovery happens on first use so an
// identity provider outage never stops TaskAI from starting.
func NewSSO(cfg SSOConfig, server *Server) *SSO {
	return &SSO{cfg: cfg, server: server, client: &http.Client{
		Timeout:       10 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}
}

func (h *SSO) provider(ctx context.Context) (*oauth2.Config, *oidc.IDTokenVerifier, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.oauth != nil {
		return h.oauth, h.verifier, nil
	}
	p, err := oidc.NewProvider(oidc.ClientContext(ctx, h.client), h.cfg.Issuer)
	if err != nil {
		return nil, nil, err
	}
	h.oauth = &oauth2.Config{
		ClientID: h.cfg.ClientID, ClientSecret: h.cfg.ClientSecret, Endpoint: p.Endpoint(),
		RedirectURL: strings.TrimRight(h.cfg.AppURL, "/") + "/api/auth/sso/callback",
		Scopes:      []string{oidc.ScopeOpenID, "profile", "email", "groups"},
	}
	h.verifier = p.VerifierContext(oidc.ClientContext(context.Background(), h.client), &oidc.Config{ClientID: h.cfg.ClientID})
	return h.oauth, h.verifier, nil
}

func randomString() string {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

func (h *SSO) sign(payload string) string {
	mac := hmac.New(sha256.New, []byte(h.cfg.StateSecret))
	mac.Write([]byte(payload))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func (h *SSO) setFlowCookie(w http.ResponseWriter, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{Name: ssoCookie, Value: value, Path: "/api/auth/sso", MaxAge: maxAge,
		HttpOnly: true, Secure: strings.HasPrefix(h.cfg.AppURL, "https://"), SameSite: http.SameSiteLaxMode})
}

// HandleStart sends the browser to the identity provider. A user who already
// has an SSO session there comes straight back signed in.
func (h *SSO) HandleStart(w http.ResponseWriter, r *http.Request) {
	next, silent := safeNext(r.URL.Query().Get("next")), r.URL.Query().Get("silent") == "1"
	oauth, _, err := h.provider(r.Context())
	if err != nil {
		h.server.logger.Error("SSO provider discovery failed", zap.Error(err))
		if silent {
			h.loginRedirect(w, r, next)
			return
		}
		h.fail(w, r, "Company sign-in is unavailable. Try again later.")
		return
	}
	flow := ssoFlow{State: randomString(), Nonce: randomString(), Verifier: oauth2.GenerateVerifier(), Issued: time.Now(), Next: next, Silent: silent}
	cookie := h.flowCookie(flow)
	if len(cookie) > ssoCookieMax {
		flow.Next = "" // a return path too long for the cookie: land on /app instead of failing sign-in
		cookie = h.flowCookie(flow)
	}
	h.setFlowCookie(w, cookie, int(ssoFlowLife.Seconds()))
	options := []oauth2.AuthCodeOption{oidc.Nonce(flow.Nonce), oauth2.S256ChallengeOption(flow.Verifier)}
	if silent {
		options = append(options, oauth2.SetAuthURLParam("prompt", "none"))
	}
	http.Redirect(w, r, oauth.AuthCodeURL(flow.State, options...), http.StatusFound)
}

// ssoCookieMax is the largest flow cookie readFlow accepts.
const ssoCookieMax = 2048

func (h *SSO) flowCookie(flow ssoFlow) string {
	data, _ := json.Marshal(flow)
	payload := base64.RawURLEncoding.EncodeToString(data)
	return payload + "." + h.sign(payload)
}

func (h *SSO) readFlow(r *http.Request) (ssoFlow, bool) {
	var flow ssoFlow
	c, err := r.Cookie(ssoCookie)
	if err != nil || len(c.Value) > ssoCookieMax {
		return flow, false
	}
	payload, sig, ok := strings.Cut(c.Value, ".")
	if !ok || subtle.ConstantTimeCompare([]byte(sig), []byte(h.sign(payload))) != 1 {
		return flow, false
	}
	data, err := base64.RawURLEncoding.DecodeString(payload)
	if err != nil || json.Unmarshal(data, &flow) != nil {
		return flow, false
	}
	age := time.Since(flow.Issued)
	return flow, age >= 0 && age <= ssoFlowLife
}

// HandleCallback verifies the identity provider response and signs the user in.
func (h *SSO) HandleCallback(w http.ResponseWriter, r *http.Request) {
	flow, ok := h.readFlow(r)
	h.setFlowCookie(w, "", -1)
	q := r.URL.Query()
	if !ok || subtle.ConstantTimeCompare([]byte(flow.State), []byte(q.Get("state"))) != 1 || q.Get("code") == "" {
		// A silent attempt without an SSO session (login_required) is not an error.
		if ok && flow.Silent {
			h.loginRedirect(w, r, flow.Next)
			return
		}
		h.fail(w, r, "The sign-in session expired. Try again.")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	oauth, verifier, err := h.provider(ctx)
	if err != nil {
		h.fail(w, r, "Company sign-in is unavailable. Try again later.")
		return
	}
	token, err := oauth.Exchange(oidc.ClientContext(ctx, h.client), q.Get("code"), oauth2.VerifierOption(flow.Verifier))
	if err != nil {
		h.server.logger.Warn("SSO code exchange failed", zap.Error(err))
		h.fail(w, r, "Company sign-in failed. Try again.")
		return
	}
	raw, _ := token.Extra("id_token").(string)
	idToken, err := verifier.Verify(ctx, raw)
	if err != nil || subtle.ConstantTimeCompare([]byte(idToken.Nonce), []byte(flow.Nonce)) != 1 {
		h.fail(w, r, "Company sign-in failed. Try again.")
		return
	}
	var c ssoClaims
	if err := idToken.Claims(&c); err != nil {
		h.fail(w, r, "Company sign-in failed. Try again.")
		return
	}
	profile, err := h.profile(idToken.Subject, c)
	if err != nil {
		h.fail(w, r, err.Error())
		return
	}
	userID, email, err := h.server.db.ResolveSSOUser(ctx, profile, h.cfg.TeamID)
	if errors.Is(err, db.ErrSSOAccountDeleted) {
		h.fail(w, r, "Your TaskAI account was removed. Ask an admin for access.")
		return
	}
	if errors.Is(err, db.ErrSSOEmailTaken) {
		h.fail(w, r, "An account with your email already exists. Ask an admin to link it to company sign-in.")
		return
	}
	if err != nil {
		h.server.logger.Error("SSO account resolution failed", zap.Error(err))
		h.fail(w, r, "Company sign-in failed. Try again.")
		return
	}
	jwt, err := auth.GenerateToken(userID, email, h.server.config.JWTSecret, h.server.config.JWTExpiry())
	if err != nil {
		h.fail(w, r, "Company sign-in failed. Try again.")
		return
	}
	h.server.LogUserActivity(ctx, userID, "login", GetClientIP(r), r.UserAgent())
	// The fragment keeps the token out of server logs and Referer headers.
	target := strings.TrimRight(h.cfg.AppURL, "/") + "/oauth/callback#sso=1&token=" + url.QueryEscape(jwt)
	if flow.Next != "" {
		target += "&next=" + url.QueryEscape(flow.Next)
	}
	http.Redirect(w, r, target, http.StatusFound)
}

// profile turns verified claims into an account profile, or refuses the user.
func (h *SSO) profile(subject string, c ssoClaims) (db.SSOProfile, error) {
	refuse := errors.New("Your company account cannot use TaskAI. Ask an admin for access.")
	email, ok := h.companyEmail(c.Email)
	if subject == "" || !c.EmailVerified || (c.Active != nil && !*c.Active) || !ok {
		return db.SSOProfile{}, refuse
	}
	return db.SSOProfile{Subject: subject, Email: email, Name: strings.TrimSpace(c.Name),
		Picture: h.safePicture(c.Picture), Admin: slices.Contains(c.Groups, h.cfg.AdminGroup)}, nil
}

// companyEmail normalizes an address and reports whether it is in the company domain.
func (h *SSO) companyEmail(raw string) (string, bool) {
	email := strings.ToLower(strings.TrimSpace(raw))
	local, domain, found := strings.Cut(email, "@")
	return email, found && local != "" && h.cfg.EmailDomain != "" && domain == strings.ToLower(h.cfg.EmailDomain)
}

// safePicture keeps only pictures served by the company Hub under /avatars/.
func (h *SSO) safePicture(raw string) string {
	u, err := url.Parse(raw)
	origin, oerr := url.Parse(h.cfg.PictureOrigin)
	if raw == "" || err != nil || oerr != nil || origin.Scheme != "https" || origin.Host == "" || u.Scheme != "https" || u.User != nil || u.Host != origin.Host ||
		u.Port() != origin.Port() || !strings.HasPrefix(u.EscapedPath(), "/avatars/") || strings.Contains(u.Path, "..") {
		return ""
	}
	return u.String()
}

func (h *SSO) fail(w http.ResponseWriter, r *http.Request, message string) {
	http.Redirect(w, r, strings.TrimRight(h.cfg.AppURL, "/")+"/login?oauth_error="+url.QueryEscape(message), http.StatusFound)
}

// HandleCompany returns the company page data: every member, how they got
// access, and the projects all members share. Only company members may read it.
func (h *SSO) HandleCompany(w http.ResponseWriter, r *http.Request) {
	userID, ok := GetUserID(r)
	if !ok {
		respondError(w, http.StatusUnauthorized, "user not authenticated", "unauthorized")
		return
	}
	name, members, projects, member, err := h.server.db.Company(r.Context(), h.cfg.TeamID, userID)
	if err != nil {
		h.server.logger.Error("company page query failed", zap.Error(err))
		respondError(w, http.StatusInternalServerError, "failed to load the company", "internal_error")
		return
	}
	if !member {
		respondError(w, http.StatusNotFound, "not a company member", "not_found")
		return
	}
	if members == nil {
		members = []db.CompanyMember{}
	}
	if projects == nil {
		projects = []db.CompanyProject{}
	}
	respondJSON(w, http.StatusOK, map[string]any{"name": name, "domain": h.cfg.EmailDomain, "members": members, "projects": projects})
}
