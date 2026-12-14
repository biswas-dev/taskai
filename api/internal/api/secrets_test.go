package api

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
)

func TestUserSecrets(t *testing.T) {
	ts := NewTestServer(t)
	defer ts.Close()
	a := ts.CreateTestUser(t, "a@example.org", "testpassword")
	b := ts.CreateTestUser(t, "b@example.org", "testpassword")
	router := chi.NewRouter()
	router.Get("/secrets", ts.HandleSecrets)
	router.Put("/secrets/{name}", ts.HandleSecrets)
	router.Post("/secrets/{name}/read", ts.HandleSecrets)
	call := func(user int64, method, path, body string, status int) string {
		t.Helper()
		r := httptest.NewRequest(method, "/secrets"+path, strings.NewReader(body))
		if user > 0 {
			r = r.WithContext(context.WithValue(r.Context(), UserIDKey, user))
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		if w.Code != status || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s %s: %d want %d", method, path, w.Code, status)
		}
		return w.Body.String()
	}
	call(0, http.MethodGet, "", "", 401)
	t.Setenv("TASKAI_VAULT_KEY", "")
	call(a, "GET", "", "", 503)
	t.Setenv("TASKAI_VAULT_KEY", strings.Repeat("ab", 32))
	create := `{"value":"synthetic-one","version":0}`
	call(a, "PUT", "/invalid-name", create, 400)
	call(a, "PUT", "/TOKEN", `{"value":"x"}`, 400)
	call(a, "PUT", "/TOKEN", `{"value":"x","version":1}`, 409)
	for _, bad := range []string{`{"value":"","version":0}`, `{"value":"a\u0000","version":0}`, `{"value":"x","version":-1}`, `{"value":"x","version":9007199254740991}`, `{"value":"` + strings.Repeat("a", 16385) + `","version":0}`} {
		call(a, "PUT", "/TOKEN", bad, 400)
	}
	call(a, "PUT", "/TOKEN", create, 200)
	call(a, "PUT", "/TOKEN", create, 409)
	call(b, "POST", "/TOKEN/read", "", 404)
	if strings.Contains(call(b, "GET", "", "", 200), "TOKEN") {
		t.Fatal("cross-user metadata")
	}
	call(b, "PUT", "/TOKEN", create, 200)
	rotate := `{"value":"synthetic-two","version":1}`
	call(a, "PUT", "/TOKEN", rotate, 200)
	call(a, "PUT", "/TOKEN", rotate, 409)
	if !strings.Contains(call(a, "POST", "/TOKEN/read", "", 200), "synthetic-two") || !strings.Contains(call(b, "POST", "/TOKEN/read", "", 200), "synthetic-one") {
		t.Fatal("incorrect value")
	}
	if strings.Contains(call(a, "GET", "", "", 200), "synthetic") {
		t.Fatal("list leaked plaintext")
	}
	var stored []byte
	if err := ts.DB.QueryRow("SELECT ciphertext FROM user_secrets WHERE owner_id=$1", a).Scan(&stored); err != nil || strings.Contains(string(stored), "synthetic") {
		t.Fatal("unsafe storage", err)
	}
	if _, err := ts.DB.Exec("UPDATE user_secrets SET ciphertext=$1,version=2 WHERE owner_id=$2", stored, b); err != nil {
		t.Fatal(err)
	}
	call(b, "POST", "/TOKEN/read", "", 503)
	t.Setenv("TASKAI_VAULT_KEY", strings.Repeat("cd", 32))
	call(a, "POST", "/TOKEN/read", "", 503)
}

func TestSecretAcrossClients(t *testing.T) {
	t.Setenv("TASKAI_VAULT_KEY", strings.Repeat("ac", 32))
	ts := NewTestServer(t)
	defer ts.Close()
	id := ts.CreateTestUser(t, "owner@example.org", "testpassword")
	router := chi.NewRouter()
	router.Use(ts.JWTAuth)
	router.Put("/api/secrets/{name}", ts.HandleSecrets)
	router.Post("/api/secrets/{name}/read", ts.HandleSecrets)
	apiKey := func(name string) string {
		k, err := ts.DB.CreateAPIKey(t.Context(), id, name, nil)
		if err != nil {
			t.Fatal(err)
		}
		return "ApiKey " + k.Key
	}
	left, right := apiKey("first"), apiKey("second")
	call := func(auth, body string) int {
		r := httptest.NewRequest("PUT", "/api/secrets/SHARED", strings.NewReader(body))
		r.Header.Set("Authorization", auth)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		return w.Code
	}
	if call(left, `{"value":"initial","version":0}`) != 200 {
		t.Fatal("create")
	}
	read := httptest.NewRequest("POST", "/api/secrets/SHARED/read", nil)
	read.Header.Set("Authorization", right)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, read)
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), "initial") {
		t.Fatal("second client cannot read")
	}
	results := make(chan int, 2)
	for _, key := range []string{left, right} {
		go func() { results <- call(key, `{"value":"updated","version":1}`) }()
	}
	first, second := <-results, <-results
	if !(first == 200 && second == 409 || first == 409 && second == 200) {
		t.Fatalf("concurrent writes: %d %d", first, second)
	}
}
