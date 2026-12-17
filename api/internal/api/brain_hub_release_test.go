package api

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"go.uber.org/zap"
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

func TestBrainHubLatest(t *testing.T) {
	dl := brainHubAssetsPrefix + "client-v0.1.17/"
	names := []string{
		"BrainHub-android-0.1.17-testkey.apk", // first on purpose: the matcher must skip it
		"BrainHub-android-0.1.17.apk",
		"BrainHub-ios-0.1.17-unsigned.ipa",
		"BrainHub-mac-0.1.17.zip",
		"Brain.Hub_0.1.17_x64-setup.exe",
		"Brain.Hub_0.1.17_x64_en-US.msi",
		"Brain.Hub_0.1.17_amd64.AppImage",
		"Brain.Hub_0.1.17_amd64.deb",
		"Brain.Hub-0.1.17-1.x86_64.rpm",
	}
	assets := []BrainHubAsset{{Name: "evil.apk", URL: "https://evil.example/BrainHub-android-evil.apk"}}
	for _, n := range names {
		assets = append(assets, BrainHubAsset{Name: n, URL: dl + n})
	}

	// serve calls the route through a router, as main.go does, and never reaches GitHub.
	serve := func(ts *Server, platform string) *httptest.ResponseRecorder {
		r := chi.NewRouter()
		r.Get("/api/brain-hub/latest/{platform}", ts.HandleBrainHubLatest)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/brain-hub/latest/"+platform, nil))
		return rec
	}
	withRelease := func(t *testing.T, assets []BrainHubAsset) *Server {
		ts := NewTestServer(t)
		t.Cleanup(ts.Close)
		ts.brainHubRelease.release = &BrainHubRelease{Tag: "client-v0.1.17", Version: "0.1.17", Assets: assets}
		ts.brainHubRelease.fetchedAt = time.Now()
		return ts.Server
	}

	t.Run("each platform redirects to its asset", func(t *testing.T) {
		ts := withRelease(t, assets)
		for platform, want := range map[string]string{
			"android":     dl + "BrainHub-android-0.1.17.apk",
			"ios":         dl + "BrainHub-ios-0.1.17-unsigned.ipa",
			"mac":         dl + "BrainHub-mac-0.1.17.zip",
			"windows":     dl + "Brain.Hub_0.1.17_x64-setup.exe",
			"windows-msi": dl + "Brain.Hub_0.1.17_x64_en-US.msi",
			"linux":       dl + "Brain.Hub_0.1.17_amd64.AppImage",
			"linux-deb":   dl + "Brain.Hub_0.1.17_amd64.deb",
			"linux-rpm":   dl + "Brain.Hub-0.1.17-1.x86_64.rpm",
		} {
			rec := serve(ts, platform)
			if rec.Code != http.StatusFound || rec.Header().Get("Location") != want {
				t.Errorf("%s: status %d, location %q, want %q", platform, rec.Code, rec.Header().Get("Location"), want)
			}
			if rec.Header().Get("Cache-Control") != "public, max-age=300" {
				t.Errorf("%s: cache %q", platform, rec.Header().Get("Cache-Control"))
			}
		}
	})

	t.Run("never offers the testkey APK, even when it is the only APK", func(t *testing.T) {
		ts := withRelease(t, []BrainHubAsset{{Name: names[0], URL: dl + names[0]}})
		rec := serve(ts, "android")
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != brainHubReleasesPage {
			t.Fatalf("status %d, location %q", rec.Code, rec.Header().Get("Location"))
		}
	})

	t.Run("unknown platform: 404 JSON error", func(t *testing.T) {
		ts := withRelease(t, assets)
		rec := serve(ts, "beos")
		if rec.Code != http.StatusNotFound || rec.Header().Get("Location") != "" || !strings.Contains(rec.Body.String(), "unknown platform") {
			t.Fatalf("status %d, location %q, body %s", rec.Code, rec.Header().Get("Location"), rec.Body.String())
		}
	})

	t.Run("no release (GitHub down, no cache): releases page", func(t *testing.T) {
		ts := NewTestServer(t)
		defer ts.Close()
		ts.brainHubRelease.failedAt = time.Now() // no GitHub call, no cached release
		rec := serve(ts.Server, "mac")
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != brainHubReleasesPage || rec.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("status %d, location %q, cache %q", rec.Code, rec.Header().Get("Location"), rec.Header().Get("Cache-Control"))
		}
	})

	t.Run("no matching asset: releases page", func(t *testing.T) {
		ts := withRelease(t, []BrainHubAsset{{Name: "BrainHub-mac-0.1.17.zip", URL: dl + "BrainHub-mac-0.1.17.zip"}})
		rec := serve(ts, "linux")
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != brainHubReleasesPage || rec.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("status %d, location %q, cache %q", rec.Code, rec.Header().Get("Location"), rec.Header().Get("Cache-Control"))
		}
	})

	t.Run("an asset outside the repository releases is never a target", func(t *testing.T) {
		ts := withRelease(t, []BrainHubAsset{{Name: "BrainHub-mac-0.1.17.zip", URL: "https://evil.example/BrainHub-mac-0.1.17.zip"}})
		rec := serve(ts, "mac")
		if rec.Header().Get("Location") != brainHubReleasesPage {
			t.Fatalf("location %q", rec.Header().Get("Location"))
		}
	})
}

func TestBrainHubLatestHubFiles(t *testing.T) {
	dl := brainHubAssetsPrefix + "hub-v0.1.26/"
	hub := &BrainHubRelease{Tag: "hub-v0.1.26", Version: "0.1.26", Assets: []BrainHubAsset{
		{Name: "hub-linux-amd64", URL: dl + "hub-linux-amd64"},
		{Name: "hub-linux-arm64", URL: dl + "hub-linux-arm64"},
		{Name: "hub-darwin-arm64", URL: dl + "hub-darwin-arm64"},
		{Name: "hub-darwin-amd64", URL: dl + "hub-darwin-amd64"},
		{Name: "hub-windows-amd64.exe", URL: dl + "hub-windows-amd64.exe"},
		{Name: "evil", URL: "https://evil.example/hub-linux-amd64"},
	}}
	serve := func(ts *Server, platform string) *httptest.ResponseRecorder {
		r := chi.NewRouter()
		r.Get("/api/brain-hub/latest/{platform}", ts.HandleBrainHubLatest)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/brain-hub/latest/"+platform, nil))
		return rec
	}
	ts := NewTestServer(t)
	defer ts.Close()
	ts.brainHubRelease.release = &BrainHubRelease{Tag: "client-v0.1.33", Version: "0.1.33"}
	ts.brainHubRelease.hub = hub
	ts.brainHubRelease.fetchedAt = time.Now()

	for platform, want := range map[string]string{
		"hub-linux-amd64": dl + "hub-linux-amd64",
		"hub-linux-arm64": dl + "hub-linux-arm64",
		"hub-mac-arm64":   dl + "hub-darwin-arm64",
		"hub-mac-amd64":   dl + "hub-darwin-amd64",
		"hub-windows":     dl + "hub-windows-amd64.exe",
	} {
		rec := serve(ts.Server, platform)
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != want {
			t.Errorf("%s: status %d, location %q, want %q", platform, rec.Code, rec.Header().Get("Location"), want)
		}
	}

	t.Run("a hub release without the file answers 404, not cached, so curl never saves an HTML page", func(t *testing.T) {
		ts.brainHubRelease.hub = &BrainHubRelease{Tag: "hub-v0.1.20", Assets: []BrainHubAsset{}}
		rec := serve(ts.Server, "hub-windows")
		if rec.Code != http.StatusNotFound || rec.Header().Get("Cache-Control") != "no-store" {
			t.Errorf("status %d, cache %q", rec.Code, rec.Header().Get("Cache-Control"))
		}
	})

	t.Run("no hub release at all answers 404", func(t *testing.T) {
		ts.brainHubRelease.hub = nil
		rec := serve(ts.Server, "hub-linux-amd64")
		if rec.Code != http.StatusNotFound {
			t.Errorf("status %d", rec.Code)
		}
	})
}

// A GitHub answer with only hub-v releases still gives the hub files, and draft, prerelease and foreign links never do.
func TestBrainHubLatestHubFromGitHub(t *testing.T) {
	dl := brainHubAssetsPrefix + "hub-v0.1.26/"
	var calls atomic.Int32
	gh := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		_, _ = w.Write([]byte(`[
			{"tag_name":"hub-v0.9.0","draft":true,"assets":[{"name":"hub-linux-amd64","browser_download_url":"` + brainHubAssetsPrefix + `hub-v0.9.0/hub-linux-amd64"}]},
			{"tag_name":"hub-v0.8.0","prerelease":true,"assets":[{"name":"hub-linux-amd64","browser_download_url":"` + brainHubAssetsPrefix + `hub-v0.8.0/hub-linux-amd64"}]},
			{"tag_name":"hub-v0.1.26","assets":[
				{"name":"hub-linux-amd64","browser_download_url":"` + dl + `hub-linux-amd64"},
				{"name":"hub-linux-arm64","browser_download_url":"https://evil.example/hub-linux-arm64"}]}]`))
	}))
	defer gh.Close()
	ts := NewTestServer(t)
	defer ts.Close()
	ts.brainHubRelease.url = gh.URL

	r := chi.NewRouter()
	r.Get("/api/brain-hub/latest/{platform}", ts.HandleBrainHubLatest)
	loc := func(platform string) string {
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/brain-hub/latest/"+platform, nil))
		return rec.Header().Get("Location")
	}
	if got := loc("hub-linux-amd64"); got != dl+"hub-linux-amd64" {
		t.Errorf("hub-linux-amd64: %q", got)
	}
	if got := loc("hub-linux-arm64"); got != "" {
		t.Errorf("a link outside the repository must not be used: %q", got)
	}
	if calls.Load() != 1 {
		t.Errorf("a hub-only answer must be cached: %d GitHub calls", calls.Load())
	}
	if got := loc("linux"); got != brainHubReleasesPage {
		t.Errorf("no client release: %q", got)
	}
}

// The hub release can sit behind many newer client releases: the fetch follows the pages.
func TestBrainHubFetchFollowsPages(t *testing.T) {
	var calls atomic.Int32
	gh := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if r.URL.Query().Get("page") == "2" {
			_, _ = w.Write([]byte(`[{"tag_name":"hub-v0.1.26","assets":[{"name":"hub-linux-amd64","browser_download_url":"` + brainHubAssetsPrefix + `hub-v0.1.26/hub-linux-amd64"}]}]`))
			return
		}
		items := make([]string, brainHubPageSize)
		for i := range items {
			items[i] = `{"tag_name":"client-v0.1.` + strconv.Itoa(200-i) + `","assets":[]}`
		}
		_, _ = w.Write([]byte("[" + strings.Join(items, ",") + "]"))
	}))
	defer gh.Close()

	client, hub, err := fetchBrainHubReleases(context.Background(), gh.URL+"?per_page=100")
	if err != nil || client == nil || client.Tag != "client-v0.1.200" {
		t.Fatalf("client %v, err %v", client, err)
	}
	if hub == nil || hub.Tag != "hub-v0.1.26" || len(hub.Assets) != 1 || calls.Load() != 2 {
		t.Fatalf("hub %v after %d calls", hub, calls.Load())
	}
}

// A refresh that finds only one kind keeps the other one from before.
func TestBrainHubCacheKeepsTheOtherKind(t *testing.T) {
	gh := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`[{"tag_name":"client-v0.1.34","assets":[]}]`))
	}))
	defer gh.Close()
	c := &brainHubReleaseCache{url: gh.URL}
	c.release = &BrainHubRelease{Tag: "client-v0.1.33"}
	c.hub = &BrainHubRelease{Tag: "hub-v0.1.26"}
	c.fetchedAt = time.Now().Add(-brainHubReleaseTTL - time.Second)
	client, hub := c.get(zap.NewNop())
	if client.Tag != "client-v0.1.34" || hub == nil || hub.Tag != "hub-v0.1.26" {
		t.Fatalf("client %v hub %v", client, hub)
	}
}

// A failing second page keeps the client release and makes the cache retry in a minute, not in ten.
func TestBrainHubPartialFetchRetriesSoon(t *testing.T) {
	var calls atomic.Int32
	gh := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if r.URL.Query().Get("page") == "2" {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		items := make([]string, brainHubPageSize)
		for i := range items {
			items[i] = `{"tag_name":"client-v0.1.` + strconv.Itoa(200-i) + `","assets":[]}`
		}
		_, _ = w.Write([]byte("[" + strings.Join(items, ",") + "]"))
	}))
	defer gh.Close()
	c := &brainHubReleaseCache{url: gh.URL + "?per_page=100"}
	client, hub := c.get(zap.NewNop())
	if client == nil || hub != nil || c.failedAt.IsZero() {
		t.Fatalf("client %v hub %v failedAt %v", client, hub, c.failedAt)
	}
	c.get(zap.NewNop())
	if calls.Load() != 2 {
		t.Errorf("the failure must be remembered for a minute: %d calls", calls.Load())
	}
}

func TestMacInstallerDownload(t *testing.T) {
	r := chi.NewRouter()
	r.Get("/api/brain-hub/latest/{platform}", (&Server{}).HandleBrainHubLatest)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest("GET", "/api/brain-hub/latest/hub-mac-dmg-v1", nil))
	if w.Code != 302 || w.Header().Get("Location") != brainHubAssetsPrefix+"mac-install-v1/BrainHub-Mac.dmg" {
		t.Fatal(w.Code, w.Header())
	}
}
