package api

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
	"github.com/gorilla/websocket"
	"go.uber.org/zap/zaptest"

	"taskai/internal/auth"
	"taskai/internal/collab"
	"taskai/internal/config"
	"taskai/internal/db"
)

// fakeIDP is a minimal OIDC provider that signs real RS256 ID tokens.
type fakeIDP struct {
	srv    *httptest.Server
	key    *rsa.PrivateKey
	claims map[string]any // claims for the next token; "nonce" is copied from the auth request
	nonce  string
	users  []map[string]any // directory API rows
}

func newFakeIDP(t *testing.T) *fakeIDP {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	f := &fakeIDP{key: key}
	mux := http.NewServeMux()
	f.srv = httptest.NewServer(mux)
	mux.HandleFunc("/.well-known/openid-configuration", func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{"issuer": f.srv.URL, "authorization_endpoint": f.srv.URL + "/authorize",
			"token_endpoint": f.srv.URL + "/token", "jwks_uri": f.srv.URL + "/jwks", "id_token_signing_alg_values_supported": []string{"RS256"}})
	})
	mux.HandleFunc("/jwks", func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(jose.JSONWebKeySet{Keys: []jose.JSONWebKey{{Key: &key.PublicKey, KeyID: "k", Algorithm: "RS256", Use: "sig"}}})
	})
	mux.HandleFunc("/token", func(w http.ResponseWriter, r *http.Request) {
		signer, _ := jose.NewSigner(jose.SigningKey{Algorithm: jose.RS256, Key: jose.JSONWebKey{Key: key, KeyID: "k"}}, nil)
		claims := map[string]any{"iss": f.srv.URL, "aud": "taskai", "exp": time.Now().Add(time.Minute).Unix(), "iat": time.Now().Unix(), "nonce": f.nonce}
		for k, v := range f.claims {
			claims[k] = v
		}
		raw, _ := jwt.Signed(signer).Claims(claims).Serialize()
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"access_token": "a", "token_type": "Bearer", "id_token": raw})
	})
	mux.HandleFunc("/api/v3/core/users/", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer directory-token" {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"pagination": map[string]int{"next": 0}, "results": f.users})
	})
	t.Cleanup(f.srv.Close)
	return f
}

// ssoTestServer uses SQLite, or a fresh PostgreSQL database when TEST_POSTGRES_DSN is set.
func ssoTestServer(t *testing.T) *TestServer {
	dsn := os.Getenv("TEST_POSTGRES_DSN")
	if dsn == "" {
		ts := NewTestServer(t)
		t.Cleanup(ts.Close)
		return ts
	}
	admin, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { admin.Close() })
	name := fmt.Sprintf("sso_test_%d", time.Now().UnixNano())
	if _, err := admin.Exec("CREATE DATABASE " + name); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = admin.Exec("DROP DATABASE " + name + " WITH (FORCE)") })
	u, _ := url.Parse(dsn)
	u.Path = "/" + name
	database, err := db.New(db.Config{Driver: "postgres", DSN: u.String(), MigrationsPath: "./../../internal/db/migrations"}, zaptest.NewLogger(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { database.Close() })
	return &TestServer{Server: NewServer(database, &config.Config{JWTSecret: "test-secret-key", JWTExpiryHours: 24}, zaptest.NewLogger(t)), DB: database}
}

func insertID(t *testing.T, ts *TestServer, query string, args ...any) int64 {
	t.Helper()
	var id int64
	if err := ts.DB.QueryRowContext(context.Background(), ts.DB.Rebind(query), args...).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

type ssoFixture struct {
	ts     *TestServer
	sso    *SSO
	idp    *fakeIDP
	teamID int64
	owner  int64
	shared int64
}

func newSSOFixture(t *testing.T) *ssoFixture {
	ts := ssoTestServer(t)
	idp := newFakeIDP(t)
	ctx := context.Background()
	owner := insertID(t, ts, `INSERT INTO users (email, password_hash) VALUES ('owner@example.com', 'x') RETURNING id`)
	var teamID int64
	if err := ts.DB.QueryRowContext(ctx, ts.DB.Rebind(`INSERT INTO teams (name, owner_id) VALUES ('Company', ?) RETURNING id`), owner).Scan(&teamID); err != nil {
		t.Fatal(err)
	}
	if _, err := ts.DB.ExecContext(ctx, ts.DB.Rebind(`INSERT INTO team_members (team_id, user_id, role, status) VALUES (?, ?, 'owner', 'active')`), teamID, owner); err != nil {
		t.Fatal(err)
	}
	shared := insertID(t, ts, `INSERT INTO projects (owner_id, name) VALUES (?, 'Engineering') RETURNING id`, owner)
	if _, err := ts.DB.ExecContext(ctx, ts.DB.Rebind(`INSERT INTO project_members (project_id, user_id, role, granted_by) VALUES (?, ?, 'owner', ?)`), shared, owner, owner); err != nil {
		t.Fatal(err)
	}
	if _, err := ts.DB.ExecContext(ctx, ts.DB.Rebind(`UPDATE projects SET team_id = ?, shared_with_team = TRUE WHERE id = ?`), teamID, shared); err != nil {
		t.Fatal(err)
	}
	ts.config.OAuthStateSecret = "state-secret"
	sso := NewSSO(SSOConfig{Issuer: idp.srv.URL, ClientID: "taskai", ClientSecret: "s", AppURL: "https://taskai.test",
		StateSecret: "state-secret", TeamID: teamID, EmailDomain: "aiagentlens.com", AdminGroup: "Company admins",
		PictureOrigin: "https://hub.aiagentlens.com"}, ts.Server)
	return &ssoFixture{ts: ts, sso: sso, idp: idp, teamID: teamID, owner: owner, shared: shared}
}

// login runs start and callback and returns the final redirect location.
func (f *ssoFixture) login(t *testing.T, claims map[string]any, tamper func(state *string)) string {
	t.Helper()
	start := httptest.NewRecorder()
	f.sso.HandleStart(start, httptest.NewRequest(http.MethodGet, "/api/auth/sso", nil))
	authURL, err := url.Parse(start.Header().Get("Location"))
	if err != nil || start.Code != http.StatusFound {
		t.Fatalf("start: %d %v", start.Code, err)
	}
	state := authURL.Query().Get("state")
	f.idp.nonce = authURL.Query().Get("nonce")
	f.idp.claims = claims
	if authURL.Query().Get("code_challenge_method") != "S256" {
		t.Fatal("PKCE challenge missing")
	}
	if tamper != nil {
		tamper(&state)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/auth/sso/callback?code=c&state="+url.QueryEscape(state), nil)
	for _, c := range start.Result().Cookies() {
		req.AddCookie(c)
	}
	rec := httptest.NewRecorder()
	f.sso.HandleCallback(rec, req)
	return rec.Header().Get("Location")
}

func member(sub, email string, groups ...any) map[string]any {
	return map[string]any{"sub": sub, "email": email, "email_verified": true, "name": "Gary Zeng", "active": true,
		"picture": "https://hub.aiagentlens.com/avatars/gary.png", "groups": groups}
}

func tokenUser(t *testing.T, location string) int64 {
	t.Helper()
	page, fragment, ok := strings.Cut(location, "#")
	params, err := url.ParseQuery(fragment)
	if !ok || err != nil || page != "https://taskai.test/oauth/callback" || params.Get("sso") != "1" || params.Get("token") == "" {
		t.Fatalf("expected signed-in redirect, got %q", location)
	}
	claims, err := auth.ValidateToken(params.Get("token"), "test-secret-key")
	if err != nil {
		t.Fatal(err)
	}
	return claims.UserID
}

func (f *ssoFixture) roles(t *testing.T, userID int64) (team, project string) {
	t.Helper()
	ctx := context.Background()
	_ = f.ts.DB.QueryRowContext(ctx, f.ts.DB.Rebind(`SELECT role FROM team_members WHERE team_id = ? AND user_id = ?`), f.teamID, userID).Scan(&team)
	_ = f.ts.DB.QueryRowContext(ctx, f.ts.DB.Rebind(`SELECT role FROM project_members WHERE project_id = ? AND user_id = ?`), f.shared, userID).Scan(&project)
	return team, project
}

func TestSSOCreatesMemberOnceAndCopiesProfile(t *testing.T) {
	f := newSSOFixture(t)
	first := tokenUser(t, f.login(t, member("sub-gary", "Gary@AIAgentLens.com"), nil))
	second := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	if first != second {
		t.Fatalf("repeat login created a second account: %d %d", first, second)
	}
	if team, project := f.roles(t, first); team != "member" || project != "member" {
		t.Fatalf("roles = %q %q", team, project)
	}
	var email, name, provider string
	_ = f.ts.DB.QueryRowContext(context.Background(), f.ts.DB.Rebind(`SELECT email, name, auth_provider FROM users WHERE id = ?`), first).Scan(&email, &name, &provider)
	if email != "gary@aiagentlens.com" || name != "Gary Zeng" || provider != db.SSOProvider {
		t.Fatalf("profile = %q %q %q", email, name, provider)
	}
	if got := f.ts.DB.UserAvatarURL(context.Background(), first); got != "https://hub.aiagentlens.com/avatars/gary.png" {
		t.Fatalf("avatar = %q", got)
	}
	// Removing the picture in SSO removes it here.
	claims := member("sub-gary", "gary@aiagentlens.com")
	delete(claims, "picture")
	tokenUser(t, f.login(t, claims, nil))
	if got := f.ts.DB.UserAvatarURL(context.Background(), first); got != "" {
		t.Fatalf("avatar not removed: %q", got)
	}
}

func TestSSOAdminGroupGrantsAndRemovesAdmin(t *testing.T) {
	f := newSSOFixture(t)
	id := tokenUser(t, f.login(t, member("sub-a", "a@aiagentlens.com", "Company admins"), nil))
	if team, project := f.roles(t, id); team != "admin" || project != "editor" {
		t.Fatalf("admin roles = %q %q", team, project)
	}
	tokenUser(t, f.login(t, member("sub-a", "a@aiagentlens.com"), nil))
	if team, project := f.roles(t, id); team != "member" || project != "member" {
		t.Fatalf("roles after group removal = %q %q", team, project)
	}
}

func TestSSORefusesUntrustedIdentities(t *testing.T) {
	f := newSSOFixture(t)
	unverified := member("sub-u", "u@aiagentlens.com")
	unverified["email_verified"] = false
	inactive := member("sub-i", "i@aiagentlens.com")
	inactive["active"] = false
	for name, claims := range map[string]map[string]any{
		"other domain": member("sub-x", "x@example.com"),
		"lookalike":    member("sub-y", "y@evil-aiagentlens.com"),
		"unverified":   unverified,
		"inactive":     inactive,
	} {
		if loc := f.login(t, claims, nil); !strings.Contains(loc, "/login?oauth_error=") {
			t.Errorf("%s: expected refusal, got %q", name, loc)
		}
	}
	if loc := f.login(t, member("sub-s", "s@aiagentlens.com"), func(s *string) { *s = "forged" }); !strings.Contains(loc, "/login?oauth_error=") {
		t.Errorf("state mismatch accepted: %q", loc)
	}
	// A token whose nonce does not match the browser flow is refused.
	claims := member("sub-n", "n@aiagentlens.com")
	claims["nonce"] = "other"
	if loc := f.login(t, claims, nil); !strings.Contains(loc, "/login?oauth_error=") {
		t.Errorf("nonce mismatch accepted: %q", loc)
	}
	var users int
	_ = f.ts.DB.QueryRowContext(context.Background(), f.ts.DB.Rebind(`SELECT count(*) FROM users`)).Scan(&users)
	if users != 1 {
		t.Fatalf("refused sign-ins created accounts: %d users", users)
	}
}

func TestSSONeverLinksExistingAccountByEmail(t *testing.T) {
	f := newSSOFixture(t)
	insertID(t, f.ts, `INSERT INTO users (email, password_hash) VALUES ('greg@aiagentlens.com', 'x') RETURNING id`)
	if loc := f.login(t, member("sub-greg", "greg@aiagentlens.com"), nil); !strings.Contains(loc, "oauth_error=") {
		t.Fatalf("email match was linked: %q", loc)
	}
}

func TestSSOLinkedOwnerKeepsEmailAndOwnership(t *testing.T) {
	f := newSSOFixture(t)
	if _, err := f.ts.DB.ExecContext(context.Background(), f.ts.DB.Rebind(`INSERT INTO oauth_providers (user_id, provider, provider_user_id) VALUES (?, ?, 'sub-owner')`), f.owner, db.SSOProvider); err != nil {
		t.Fatal(err)
	}
	if id := tokenUser(t, f.login(t, member("sub-owner", "anshuman@aiagentlens.com", "Company admins"), nil)); id != f.owner {
		t.Fatalf("owner signed in as %d", id)
	}
	var email string
	_ = f.ts.DB.QueryRowContext(context.Background(), f.ts.DB.Rebind(`SELECT email FROM users WHERE id = ?`), f.owner).Scan(&email)
	if team, project := f.roles(t, f.owner); email != "owner@example.com" || team != "owner" || project != "owner" {
		t.Fatalf("owner changed: %q %q %q", email, team, project)
	}
}

func TestSSOPictureMustComeFromHubAvatars(t *testing.T) {
	f := newSSOFixture(t)
	for _, raw := range []string{"http://hub.aiagentlens.com/avatars/a.png", "https://evil.example/avatars/a.png",
		"https://hub.aiagentlens.com:8443/avatars/a.png", "https://u:p@hub.aiagentlens.com/avatars/a.png",
		"https://hub.aiagentlens.com/other/a.png", "https://hub.aiagentlens.com/avatars/../x", "javascript:alert(1)"} {
		if got := f.sso.safePicture(raw); got != "" {
			t.Errorf("accepted %q", raw)
		}
	}
	if got := f.sso.safePicture("https://hub.aiagentlens.com/avatars/a.png"); got == "" {
		t.Error("refused a Hub avatar")
	}
}

func TestSSODirectorySyncRemovesDisabledAndUpdatesAdmins(t *testing.T) {
	f := newSSOFixture(t)
	gary := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	greg := tokenUser(t, f.login(t, member("sub-greg", "greg@aiagentlens.com"), nil))
	ctx := context.Background()

	// An outage or an empty directory changes nothing.
	if err := f.sso.SyncDirectory(ctx, "wrong-token"); err == nil {
		t.Fatal("expected directory error")
	}
	if err := f.sso.SyncDirectory(ctx, "directory-token"); err == nil {
		t.Fatal("expected refusal of an empty directory")
	}
	if team, _ := f.roles(t, greg); team != "member" {
		t.Fatalf("directory failure removed access: %q", team)
	}

	f.idp.users = []map[string]any{
		{"uid": "sub-gary", "email": "gary@aiagentlens.com", "is_active": true, "groups_obj": []map[string]string{{"name": "Company admins"}}},
		{"uid": "sub-greg", "email": "greg@aiagentlens.com", "is_active": false},
	}
	if err := f.sso.SyncDirectory(ctx, "directory-token"); err != nil {
		t.Fatal(err)
	}
	if team, project := f.roles(t, gary); team != "admin" || project != "editor" {
		t.Fatalf("gary = %q %q", team, project)
	}
	if team, project := f.roles(t, greg); team != "" || project != "" {
		t.Fatalf("disabled greg kept access: %q %q", team, project)
	}
}

func TestForgotPasswordIgnoresSSOAccounts(t *testing.T) {
	f := newSSOFixture(t)
	id := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	rec := httptest.NewRecorder()
	f.ts.HandleForgotPassword(rec, httptest.NewRequest(http.MethodPost, "/api/auth/forgot-password", strings.NewReader(`{"email":"gary@aiagentlens.com"}`)))
	var tokens int
	_ = f.ts.DB.QueryRowContext(context.Background(), f.ts.DB.Rebind(`SELECT count(*) FROM password_reset_tokens WHERE user_id = ?`), id).Scan(&tokens)
	if rec.Code != http.StatusOK || tokens != 0 {
		t.Fatalf("status %d, reset tokens %d", rec.Code, tokens)
	}
}

// authStatus calls a protected handler through JWTAuth with the given header.
func authStatus(f *ssoFixture, header string) int {
	req := httptest.NewRequest(http.MethodGet, "/api/me", nil)
	req.Header.Set("Authorization", header)
	rec := httptest.NewRecorder()
	f.ts.JWTAuth(http.HandlerFunc(f.ts.HandleMe)).ServeHTTP(rec, req)
	return rec.Code
}

func TestSSODisabledAccountLosesJWTAndAPIKeyEvenAsProjectOwner(t *testing.T) {
	f := newSSOFixture(t)
	ctx := context.Background()
	location := f.login(t, member("sub-greg", "greg@aiagentlens.com"), nil)
	greg := tokenUser(t, location)
	_, fragment, _ := strings.Cut(location, "#")
	params, _ := url.ParseQuery(fragment)
	jwtToken := params.Get("token")
	// Greg owns a company project, so membership removal alone would not end his access.
	insertID(t, f.ts, `INSERT INTO projects (owner_id, name, team_id, shared_with_team) VALUES (?, 'Greg project', ?, TRUE) RETURNING id`, greg, f.teamID)
	key, err := f.ts.DB.CreateAPIKey(ctx, greg, "cli", nil)
	if err != nil {
		t.Fatal(err)
	}
	if authStatus(f, "Bearer "+jwtToken) != http.StatusOK || authStatus(f, "ApiKey "+key.Key) != http.StatusOK {
		t.Fatal("active account refused")
	}
	f.idp.users = []map[string]any{{"uid": "sub-greg", "email": "greg@aiagentlens.com", "is_active": false}}
	if err := f.sso.SyncDirectory(ctx, "directory-token"); err != nil {
		t.Fatal(err)
	}
	if authStatus(f, "Bearer "+jwtToken) != http.StatusUnauthorized || authStatus(f, "ApiKey "+key.Key) != http.StatusUnauthorized {
		t.Fatal("disabled account kept JWT or API key access")
	}
	// Reactivation in SSO restores the account.
	f.idp.users[0]["is_active"] = true
	if err := f.sso.SyncDirectory(ctx, "directory-token"); err != nil {
		t.Fatal(err)
	}
	if authStatus(f, "Bearer "+jwtToken) != http.StatusOK {
		t.Fatal("reactivated account still refused")
	}
}

func TestSSOLinkedOwnerIsNeverBlocked(t *testing.T) {
	f := newSSOFixture(t)
	if _, err := f.ts.DB.ExecContext(context.Background(), f.ts.DB.Rebind(`INSERT INTO oauth_providers (user_id, provider, provider_user_id) VALUES (?, ?, 'sub-owner')`), f.owner, db.SSOProvider); err != nil {
		t.Fatal(err)
	}
	// A company project owned by another member, shared with the team.
	gary := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	garyProject := insertID(t, f.ts, `INSERT INTO projects (owner_id, name, team_id, shared_with_team) VALUES (?, 'Gary project', ?, TRUE) RETURNING id`, gary, f.teamID)
	if _, err := f.ts.DB.ExecContext(context.Background(), f.ts.DB.Rebind(`INSERT INTO project_members (project_id, user_id, role, granted_by, via_team) VALUES (?, ?, 'owner', ?, TRUE)`), garyProject, f.owner, gary); err != nil {
		t.Fatal(err)
	}
	f.idp.users = []map[string]any{{"uid": "sub-owner", "email": "anshuman@aiagentlens.com", "is_active": false},
		{"uid": "sub-gary", "email": "gary@aiagentlens.com", "is_active": true}}
	if err := f.sso.SyncDirectory(context.Background(), "directory-token"); err != nil {
		t.Fatal(err)
	}
	var kept int
	_ = f.ts.DB.QueryRowContext(context.Background(), f.ts.DB.Rebind(`SELECT count(*) FROM project_members WHERE project_id = ? AND user_id = ?`), garyProject, f.owner).Scan(&kept)
	if kept != 1 {
		t.Fatal("owner lost access to a project another member owns")
	}
	token := f.ts.GenerateTestToken(t, f.owner, "owner@example.com")
	if authStatus(f, "Bearer "+token) != http.StatusOK {
		t.Fatal("emergency owner account was blocked")
	}
	if team, project := f.roles(t, f.owner); team != "owner" || project != "owner" {
		t.Fatalf("owner lost ownership: %q %q", team, project)
	}
}

func TestSSOSyncSkipsSoftDeletedUsersAndTrimsEmail(t *testing.T) {
	f := newSSOFixture(t)
	ctx := context.Background()
	gary := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	nakul := tokenUser(t, f.login(t, member("sub-nakul", "nakul@aiagentlens.com"), nil))
	if _, err := f.ts.DB.ExecContext(ctx, f.ts.DB.Rebind(`DELETE FROM team_members WHERE user_id = ?`), nakul); err != nil {
		t.Fatal(err)
	}
	if _, err := f.ts.DB.ExecContext(ctx, f.ts.DB.Rebind(`UPDATE users SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?`), nakul); err != nil {
		t.Fatal(err)
	}
	f.idp.users = []map[string]any{
		{"uid": "sub-gary", "email": " Gary@aiagentlens.com ", "is_active": true},
		{"uid": "sub-nakul", "email": "nakul@aiagentlens.com", "is_active": true},
	}
	if err := f.sso.SyncDirectory(ctx, "directory-token"); err != nil {
		t.Fatal(err)
	}
	if team, _ := f.roles(t, gary); team != "member" {
		t.Fatalf("trimmed email lost access: %q", team)
	}
	if team, _ := f.roles(t, nakul); team != "" {
		t.Fatalf("soft-deleted user re-added: %q", team)
	}
}

func TestSSOAccountCannotSetPassword(t *testing.T) {
	f := newSSOFixture(t)
	id := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	rec, req := f.ts.MakeAuthRequest(t, http.MethodPost, "/api/settings/password", map[string]string{"new_password": "NewPassword123!"}, id, nil)
	f.ts.HandleChangePassword(rec, req)
	var provider string
	_ = f.ts.DB.QueryRowContext(context.Background(), f.ts.DB.Rebind(`SELECT auth_provider FROM users WHERE id = ?`), id).Scan(&provider)
	if rec.Code != http.StatusForbidden || provider != db.SSOProvider {
		t.Fatalf("status %d, provider %q", rec.Code, provider)
	}
}

func TestSSORefusesSoftDeletedAccount(t *testing.T) {
	f := newSSOFixture(t)
	id := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	if _, err := f.ts.DB.ExecContext(context.Background(), f.ts.DB.Rebind(`UPDATE users SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?`), id); err != nil {
		t.Fatal(err)
	}
	if loc := f.login(t, member("sub-gary", "gary.new@aiagentlens.com"), nil); !strings.Contains(loc, "oauth_error=") || !strings.Contains(loc, "removed") {
		t.Fatalf("deleted account signed in or got the wrong message: %q", loc)
	}
	var users int
	_ = f.ts.DB.QueryRowContext(context.Background(), `SELECT count(*) FROM users`).Scan(&users)
	if users != 2 {
		t.Fatalf("a duplicate account was created: %d users", users)
	}
}

func TestSSOEmptyConfigRefusesEverything(t *testing.T) {
	f := newSSOFixture(t)
	f.sso.cfg.EmailDomain, f.sso.cfg.PictureOrigin = "", ""
	if _, ok := f.sso.companyEmail("alice"); ok {
		t.Error("accepted an address with no domain")
	}
	if f.sso.safePicture("https:///avatars/a.png") != "" {
		t.Error("accepted a picture with no configured origin")
	}
}

func TestSSOAccountCannotLinkOtherProvider(t *testing.T) {
	f := newSSOFixture(t)
	id := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	if _, err := db.NewOAuthStore(f.ts.DB).LinkOAuthProvider(context.Background(), id, "google", "g-1"); err == nil {
		t.Fatal("Google was linked to a company SSO account")
	}
	if _, err := db.NewOAuthStore(f.ts.DB).LinkOAuthProvider(context.Background(), f.owner, "google", "g-2"); err != nil {
		t.Fatalf("a normal account could not link Google: %v", err)
	}
}

func TestSSODisabledAccountLosesWebSockets(t *testing.T) {
	f := newSSOFixture(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	f.ts.SetAuthService(auth.NewService("test-secret-key", time.Hour))
	f.ts.SetCollabManager(collab.NewManager(ctx, zaptest.NewLogger(t)))
	location := f.login(t, member("sub-greg", "greg@aiagentlens.com"), nil)
	tokenUser(t, location)
	_, fragment, _ := strings.Cut(location, "#")
	params, _ := url.ParseQuery(fragment)
	jwtToken := params.Get("token")
	srv := httptest.NewServer(http.HandlerFunc(f.ts.HandleUserWebSocket))
	defer srv.Close()
	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") + "/?token=" + url.QueryEscape(jwtToken)
	conn, _, err := websocket.DefaultDialer.Dial(wsURL, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	time.Sleep(100 * time.Millisecond) // let the manager register the client

	f.idp.users = []map[string]any{{"uid": "sub-greg", "email": "greg@aiagentlens.com", "is_active": false}}
	if err := f.sso.SyncDirectory(context.Background(), "directory-token"); err != nil {
		t.Fatal(err)
	}
	_ = conn.SetReadDeadline(time.Now().Add(3 * time.Second))
	for {
		if _, _, err := conn.ReadMessage(); err != nil {
			if ne, ok := err.(interface{ Timeout() bool }); ok && ne.Timeout() {
				t.Fatal("open socket of a disabled user stayed connected")
			}
			break
		}
	}
	if _, resp, err := websocket.DefaultDialer.Dial(wsURL, nil); err == nil || resp == nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatal("disabled user opened a new socket")
	}
}

func TestSSOAccountCannotUseResetTokenOrPasswordLogin(t *testing.T) {
	f := newSSOFixture(t)
	ctx := context.Background()
	id := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	// As if an admin issued a reset link, and a password hash was set earlier.
	hash, _ := auth.HashPassword("Password123!")
	if _, err := f.ts.DB.ExecContext(ctx, f.ts.DB.Rebind(`UPDATE users SET password_hash = ? WHERE id = ?`), hash, id); err != nil {
		t.Fatal(err)
	}
	// Password reset tokens exist only in the PostgreSQL schema.
	if f.ts.DB.Driver == "postgres" {
		if _, err := f.ts.DB.ExecContext(ctx, f.ts.DB.Rebind(`INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES (?, 'admin-reset', ?)`), id, time.Now().Add(time.Hour)); err != nil {
			t.Fatal(err)
		}
		rec := httptest.NewRecorder()
		f.ts.HandleResetPassword(rec, httptest.NewRequest(http.MethodPost, "/api/auth/reset-password", strings.NewReader(`{"token":"admin-reset","password":"NewPassword123!"}`)))
		if rec.Code != http.StatusForbidden {
			t.Fatalf("reset token accepted for SSO account: %d", rec.Code)
		}
	}
	rec := httptest.NewRecorder()
	f.ts.HandleLogin(rec, httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"email":"gary@aiagentlens.com","password":"Password123!"}`)))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("password login accepted for SSO account: %d", rec.Code)
	}
}

func TestSSOReactivationRestoresHandGrantedAccess(t *testing.T) {
	f := newSSOFixture(t)
	ctx := context.Background()
	greg := tokenUser(t, f.login(t, member("sub-greg", "greg@aiagentlens.com"), nil))
	private := insertID(t, f.ts, `INSERT INTO projects (owner_id, name, team_id, shared_with_team) VALUES (?, 'Private', ?, FALSE) RETURNING id`, f.owner, f.teamID)
	if _, err := f.ts.DB.ExecContext(ctx, f.ts.DB.Rebind(`INSERT INTO project_members (project_id, user_id, role, granted_by) VALUES (?, ?, 'editor', ?)`), private, greg, f.owner); err != nil {
		t.Fatal(err)
	}
	grant := func() (role string) {
		_ = f.ts.DB.QueryRowContext(ctx, f.ts.DB.Rebind(`SELECT role FROM project_members WHERE project_id = ? AND user_id = ?`), private, greg).Scan(&role)
		return role
	}
	f.idp.users = []map[string]any{{"uid": "sub-greg", "email": "greg@aiagentlens.com", "is_active": false}}
	if err := f.sso.SyncDirectory(ctx, "directory-token"); err != nil {
		t.Fatal(err)
	}
	if blocked, _ := f.ts.DB.IsUserDeleted(ctx, greg); !blocked {
		t.Fatal("disabled account not blocked")
	}
	if team, shared := f.roles(t, greg); team != "" || shared != "" {
		t.Fatalf("team access kept: %q %q", team, shared)
	}
	f.idp.users[0]["is_active"] = true
	if err := f.sso.SyncDirectory(ctx, "directory-token"); err != nil {
		t.Fatal(err)
	}
	if grant() != "editor" {
		t.Fatalf("hand-granted access lost after reactivation: %q", grant())
	}
	if team, shared := f.roles(t, greg); team != "member" || shared != "member" {
		t.Fatalf("team access not restored: %q %q", team, shared)
	}
}

func TestSSOLinkedMemberLosesCompanyAccessButKeepsAccount(t *testing.T) {
	f := newSSOFixture(t)
	ctx := context.Background()
	local := insertID(t, f.ts, `INSERT INTO users (email, password_hash) VALUES ('nakul@example.com', 'x') RETURNING id`)
	if _, err := f.ts.DB.ExecContext(ctx, f.ts.DB.Rebind(`INSERT INTO oauth_providers (user_id, provider, provider_user_id) VALUES (?, ?, 'sub-nakul')`), local, db.SSOProvider); err != nil {
		t.Fatal(err)
	}
	tokenUser(t, f.login(t, member("sub-nakul", "nakul@aiagentlens.com"), nil))
	if _, err := f.ts.DB.ExecContext(ctx, f.ts.DB.Rebind(`UPDATE project_members SET via_team = FALSE WHERE user_id = ?`), local); err != nil {
		t.Fatal(err) // as if granted by hand
	}
	f.idp.users = []map[string]any{{"uid": "sub-nakul", "email": "nakul@aiagentlens.com", "is_active": false}}
	removed, err := f.ts.DB.RemoveSSOMember(ctx, f.teamID, local)
	if err != nil || !removed {
		t.Fatalf("first removal: %v %v", removed, err)
	}
	if team, project := f.roles(t, local); team != "" || project != "" {
		t.Fatalf("linked account kept company access: %q %q", team, project)
	}
	if blocked, _ := f.ts.DB.IsUserDeleted(ctx, local); blocked {
		t.Fatal("linked local account was blocked")
	}
	if removed, _ := f.ts.DB.RemoveSSOMember(ctx, f.teamID, local); removed {
		t.Fatal("repeat removal reported a change, so sockets would close every sync")
	}
}

func TestOwnerSetRoleSurvivesSSOSync(t *testing.T) {
	f := newSSOFixture(t)
	ctx := context.Background()
	gary := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	if _, err := f.ts.DB.ExecContext(ctx, f.ts.DB.Rebind(`UPDATE project_members SET role = 'viewer', via_team = FALSE WHERE project_id = ? AND user_id = ?`), f.shared, gary); err != nil {
		t.Fatal(err) // what HandleUpdateProjectMember now stores
	}
	tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com", "Company admins"), nil))
	if _, project := f.roles(t, gary); project != "viewer" {
		t.Fatalf("SSO sync overwrote a role set by the owner: %q", project)
	}
}

func TestSSODirectoryPreCreatesCompanyMembers(t *testing.T) {
	f := newSSOFixture(t)
	ctx := context.Background()
	insertID(t, f.ts, `INSERT INTO users (email, password_hash) VALUES ('taken@aiagentlens.com', 'x') RETURNING id`)
	f.idp.users = []map[string]any{
		{"uid": "sub-gary", "email": "gary@aiagentlens.com", "name": "Gary Zeng", "is_active": true, "groups_obj": []map[string]string{{"name": "Company admins"}}, "attributes": map[string]any{"avatar": "https://hub.aiagentlens.com/avatars/gary.png"}},
		{"uid": "sub-nakul", "email": "nakul@aiagentlens.com", "name": "Nakul", "is_active": true, "attributes": map[string]any{"avatar": "https://evil.example/x.png"}},
		{"uid": "sub-off", "email": "off@aiagentlens.com", "is_active": false},
		{"uid": "sub-out", "email": "out@example.com", "is_active": true},
		{"uid": "sub-taken", "email": "taken@aiagentlens.com", "is_active": true},
		{"uid": "", "email": "nouid@aiagentlens.com", "is_active": true},
	}
	for range 2 { // a second run changes nothing
		if err := f.sso.SyncDirectory(ctx, "directory-token"); err != nil {
			t.Fatal(err)
		}
	}
	type row struct {
		id             int64
		name, avatar   string
		team, provider string
	}
	get := func(email string) (r row) {
		_ = f.ts.DB.QueryRowContext(ctx, f.ts.DB.Rebind(`SELECT u.id, COALESCE(u.name,''), COALESCE(u.avatar_url,''), COALESCE(tm.role,''), u.auth_provider FROM users u
			LEFT JOIN team_members tm ON tm.user_id = u.id AND tm.team_id = ? WHERE u.email = ?`), f.teamID, email).Scan(&r.id, &r.name, &r.avatar, &r.team, &r.provider)
		return r
	}
	if g := get("gary@aiagentlens.com"); g.team != "admin" || g.name != "Gary Zeng" || g.avatar != "https://hub.aiagentlens.com/avatars/gary.png" || g.provider != db.SSOProvider {
		t.Fatalf("gary = %+v", g)
	}
	if n := get("nakul@aiagentlens.com"); n.team != "member" || n.avatar != "" {
		t.Fatalf("nakul = %+v (a picture from another site must be dropped)", n)
	}
	for _, email := range []string{"off@aiagentlens.com", "out@example.com", "nouid@aiagentlens.com"} {
		if r := get(email); r.id != 0 {
			t.Fatalf("%s was created", email)
		}
	}
	if r := get("taken@aiagentlens.com"); r.team != "" || r.provider == db.SSOProvider {
		t.Fatal("an existing local account was linked by email")
	}
	var users int
	_ = f.ts.DB.QueryRowContext(ctx, `SELECT count(*) FROM users`).Scan(&users)
	if users != 4 { // owner, taken, gary, nakul
		t.Fatalf("users = %d", users)
	}
	// First sign-in finds the pre-created account by subject.
	if id := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com", "Company admins"), nil)); id != get("gary@aiagentlens.com").id {
		t.Fatal("sign-in did not use the pre-created account")
	}
}

func TestSSOSafeNext(t *testing.T) {
	for raw, want := range map[string]string{
		"/app/projects/12?tab=wiki&page=484": "/app/projects/12?tab=wiki&page=484",
		"/app":                               "/app", "": "", "//evil.example/x": "", "https://evil.example": "", "/api/auth/sso": "",
		"/oauth/callback": "", "/\\evil.example": "", "app": "", "/a\r\nb": "", "/\t/evil.example": "",
	} {
		if got := safeNext(raw); got != want {
			t.Errorf("safeNext(%q) = %q, want %q", raw, got, want)
		}
	}
}

func TestSSOSilentStartAndReturnPath(t *testing.T) {
	f := newSSOFixture(t)
	start := httptest.NewRecorder()
	f.sso.HandleStart(start, httptest.NewRequest(http.MethodGet, "/api/auth/sso?silent=1&next="+url.QueryEscape("/app/projects/12?tab=wiki"), nil))
	authURL, _ := url.Parse(start.Header().Get("Location"))
	if authURL.Query().Get("prompt") != "none" {
		t.Fatal("silent start did not send prompt=none")
	}
	// The provider answers login_required: back to the login page, no error shown.
	req := httptest.NewRequest(http.MethodGet, "/api/auth/sso/callback?error=login_required&state="+url.QueryEscape(authURL.Query().Get("state")), nil)
	for _, c := range start.Result().Cookies() {
		req.AddCookie(c)
	}
	rec := httptest.NewRecorder()
	f.sso.HandleCallback(rec, req)
	if loc := rec.Header().Get("Location"); loc != "https://taskai.test/login?next="+url.QueryEscape("/app/projects/12?tab=wiki") {
		t.Fatalf("silent failure went to %q", loc)
	}
	// A normal sign-in with next returns the user to that page.
	loc := f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil)
	if strings.Contains(loc, "next=") {
		t.Fatal("next added without being asked")
	}
	nf := newSSOFixture(t)
	s2 := httptest.NewRecorder()
	nf.sso.HandleStart(s2, httptest.NewRequest(http.MethodGet, "/api/auth/sso?next=%2Fapp%2Fcompany", nil))
	u2, _ := url.Parse(s2.Header().Get("Location"))
	if u2.Query().Get("prompt") != "" {
		t.Fatal("interactive start sent prompt")
	}
	nf.idp.nonce, nf.idp.claims = u2.Query().Get("nonce"), member("sub-gary", "gary@aiagentlens.com")
	r2 := httptest.NewRequest(http.MethodGet, "/api/auth/sso/callback?code=c&state="+url.QueryEscape(u2.Query().Get("state")), nil)
	for _, c := range s2.Result().Cookies() {
		r2.AddCookie(c)
	}
	w2 := httptest.NewRecorder()
	nf.sso.HandleCallback(w2, r2)
	if loc := w2.Header().Get("Location"); !strings.Contains(loc, "#sso=1&token=") || !strings.HasSuffix(loc, "&next="+url.QueryEscape("/app/company")) {
		t.Fatalf("return path lost: %q", loc)
	}
}

func TestSSOCompanyPageListsMembersForMembersOnly(t *testing.T) {
	f := newSSOFixture(t)
	gary := tokenUser(t, f.login(t, member("sub-gary", "gary@aiagentlens.com"), nil))
	f.idp.users = []map[string]any{{"uid": "sub-nakul", "email": "nakul@aiagentlens.com", "name": "Nakul", "is_active": true}, {"uid": "sub-gary", "email": "gary@aiagentlens.com", "is_active": true}}
	if err := f.sso.SyncDirectory(context.Background(), "directory-token"); err != nil {
		t.Fatal(err)
	}
	outsider := insertID(t, f.ts, `INSERT INTO users (email, password_hash) VALUES ('other@example.com', 'x') RETURNING id`)
	call := func(userID int64) *httptest.ResponseRecorder {
		rec, req := f.ts.MakeAuthRequest(t, http.MethodGet, "/api/company", nil, userID, nil)
		f.sso.HandleCompany(rec, req)
		return rec
	}
	if rec := call(outsider); rec.Code != http.StatusNotFound {
		t.Fatalf("outsider read the company: %d", rec.Code)
	}
	rec := call(gary)
	var body struct {
		Members []struct {
			Email, Role, Status string
			ViaSSO              bool `json:"via_sso"`
		}
		Projects []struct{ Name string }
	}
	if rec.Code != 200 || json.Unmarshal(rec.Body.Bytes(), &body) != nil {
		t.Fatalf("company page: %d %s", rec.Code, rec.Body.String())
	}
	status := map[string]string{}
	for _, m := range body.Members {
		status[m.Email] = m.Status
	}
	if len(body.Members) != 3 || status["nakul@aiagentlens.com"] != "not_signed_in" || len(body.Projects) != 1 || body.Projects[0].Name != "Engineering" {
		t.Fatalf("company page body: %+v", body)
	}
	// A member disabled in SSO loses access but stays visible as disabled.
	f.idp.users = []map[string]any{{"uid": "sub-nakul", "email": "nakul@aiagentlens.com", "is_active": false}, {"uid": "sub-gary", "email": "gary@aiagentlens.com", "is_active": true}}
	if err := f.sso.SyncDirectory(context.Background(), "directory-token"); err != nil {
		t.Fatal(err)
	}
	rec = call(gary)
	body.Members = nil
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	status = map[string]string{}
	for _, m := range body.Members {
		status[m.Email] = m.Status
	}
	if status["nakul@aiagentlens.com"] != "disabled" || len(body.Members) != 3 {
		t.Fatalf("disabled member not listed as disabled: %+v", body.Members)
	}
}

func TestSSOLongReturnPathStillSignsIn(t *testing.T) {
	f := newSSOFixture(t)
	long := "/app?" + strings.Repeat("x=1&", 200)
	start := httptest.NewRecorder()
	f.sso.HandleStart(start, httptest.NewRequest(http.MethodGet, "/api/auth/sso?next="+url.QueryEscape(long), nil))
	for _, c := range start.Result().Cookies() {
		if c.Name == ssoCookie && len(c.Value) > ssoCookieMax {
			t.Fatalf("flow cookie %d bytes", len(c.Value))
		}
	}
	authURL, _ := url.Parse(start.Header().Get("Location"))
	f.idp.nonce, f.idp.claims = authURL.Query().Get("nonce"), member("sub-gary", "gary@aiagentlens.com")
	req := httptest.NewRequest(http.MethodGet, "/api/auth/sso/callback?code=c&state="+url.QueryEscape(authURL.Query().Get("state")), nil)
	for _, c := range start.Result().Cookies() {
		req.AddCookie(c)
	}
	rec := httptest.NewRecorder()
	f.sso.HandleCallback(rec, req)
	tokenUser(t, rec.Header().Get("Location")) // signed in, landing on /app
}
