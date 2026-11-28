package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestBrainHubRelease(t *testing.T) {
	var calls atomic.Int32
	var fail atomic.Bool
	gh := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if r.Header.Get("User-Agent") == "" {
			t.Error("GitHub needs a User-Agent")
		}
		if fail.Load() {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		dl := brainHubAssetsPrefix
		_, _ = w.Write([]byte(`[
			{"tag_name":"hub-v0.1.18","assets":[{"name":"hub-linux-amd64","browser_download_url":"` + dl + `hub-v0.1.18/hub-linux-amd64"}]},
			{"tag_name":"client-v0.2.0","draft":true,"assets":[]},
			{"tag_name":"client-v0.1.99","prerelease":true,"assets":[]},
			{"tag_name":"client-v0.1.17","assets":[
				{"name":"BrainHub-mac-0.1.17.zip","browser_download_url":"` + dl + `client-v0.1.17/BrainHub-mac-0.1.17.zip"},
				{"name":"evil.exe","browser_download_url":"https://evil.example/evil.exe"}]}]`))
	}))
	defer gh.Close()

	ts := NewTestServer(t)
	defer ts.Close()
	ts.brainHubRelease.url = gh.URL
	get := func() *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		ts.HandleBrainHubRelease(rec, httptest.NewRequest(http.MethodGet, "/api/brain-hub/release", nil))
		return rec
	}

	t.Run("newest published client release, repo links only", func(t *testing.T) {
		rec := get()
		if rec.Code != http.StatusOK || rec.Header().Get("Cache-Control") != "public, max-age=600" {
			t.Fatalf("status %d, cache %q: %s", rec.Code, rec.Header().Get("Cache-Control"), rec.Body.String())
		}
		var rel BrainHubRelease
		if err := json.Unmarshal(rec.Body.Bytes(), &rel); err != nil {
			t.Fatal(err)
		}
		if rel.Tag != "client-v0.1.17" || rel.Version != "0.1.17" || len(rel.Assets) != 1 || rel.Assets[0].Name != "BrainHub-mac-0.1.17.zip" {
			t.Fatalf("release %+v", rel)
		}
	})

	t.Run("cached: many concurrent requests, no new GitHub call", func(t *testing.T) {
		var wg sync.WaitGroup
		for i := 0; i < 20; i++ {
			wg.Add(1)
			go func() { defer wg.Done(); get() }()
		}
		wg.Wait()
		if n := calls.Load(); n != 1 {
			t.Fatalf("%d GitHub calls, want 1", n)
		}
	})

	t.Run("after the TTL GitHub fails: stale release, then one retry per minute", func(t *testing.T) {
		fail.Store(true)
		ts.brainHubRelease.fetchedAt = time.Now().Add(-brainHubReleaseTTL - time.Second)
		if rec := get(); rec.Code != http.StatusOK {
			t.Fatalf("stale release not served: %d", rec.Code)
		}
		get()
		if n := calls.Load(); n != 2 {
			t.Fatalf("%d GitHub calls, want 2 (no retry within a minute)", n)
		}
	})

	t.Run("never fetched and GitHub fails: 502", func(t *testing.T) {
		fresh := NewTestServer(t)
		defer fresh.Close()
		fresh.brainHubRelease.url = gh.URL
		rec := httptest.NewRecorder()
		fresh.HandleBrainHubRelease(rec, httptest.NewRequest(http.MethodGet, "/api/brain-hub/release", nil))
		if rec.Code != http.StatusBadGateway {
			t.Fatalf("status %d", rec.Code)
		}
	})
}
