package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"go.uber.org/zap"
)

// The landing page's Brain Hub download buttons read the newest desktop client release from this server, not
// from GitHub in each visitor's browser: GitHub allows 60 unauthenticated calls per hour per IP, and a browser
// call would send every visitor's IP to GitHub. One server call every 10 minutes is enough.

const (
	brainHubReleasesURL  = "https://api.github.com/repos/anchoo2kewl/llm-brain/releases?per_page=100"
	brainHubReleaseTTL   = 10 * time.Minute
	brainHubRetryAfter   = time.Minute // after a failed GitHub call, wait this long before the next one
	brainHubMaxBody      = 8 << 20
	brainHubAssetsPrefix = "https://github.com/anchoo2kewl/llm-brain/releases/download/"
	brainHubReleasesPage = "https://github.com/anchoo2kewl/llm-brain/releases"
)

// brainHubPlatforms picks the file of each platform from the file names of a release. File names carry the
// version, so the stable /api/brain-hub/latest/{platform} links find the file by its shape, not its full name.
var brainHubPlatforms = map[string]func(name string) bool{
	"mac":         func(n string) bool { return strings.HasPrefix(n, "BrainHub-mac-") && strings.HasSuffix(n, ".zip") },
	"windows":     func(n string) bool { return strings.HasSuffix(n, "_x64-setup.exe") },
	"windows-msi": func(n string) bool { return strings.HasSuffix(n, ".msi") },
	"linux":       func(n string) bool { return strings.HasSuffix(n, ".AppImage") },
	"linux-deb":   func(n string) bool { return strings.HasSuffix(n, ".deb") },
	"linux-rpm":   func(n string) bool { return strings.HasSuffix(n, ".rpm") },
	// Older releases also had a BrainHub-android-<version>-testkey.apk debug build. Never offer it.
	"android": func(n string) bool {
		return strings.HasPrefix(n, "BrainHub-android-") && strings.HasSuffix(n, ".apk") && !strings.Contains(n, "testkey")
	},
	"ios": func(n string) bool { return strings.HasPrefix(n, "BrainHub-ios-") && strings.HasSuffix(n, ".ipa") },
}

// brainHubHubPlatforms picks the file of each hub (server) platform from the newest hub-v release. Hub files have
// fixed names, so the link /api/brain-hub/latest/{platform} stays the same when the version changes.
var brainHubHubPlatforms = map[string]string{
	"hub-linux-amd64": "hub-linux-amd64",
	"hub-linux-arm64": "hub-linux-arm64",
	"hub-mac-arm64":   "hub-darwin-arm64",
	"hub-mac-amd64":   "hub-darwin-amd64",
	"hub-windows":     "hub-windows-amd64.exe",
}

// BrainHubAsset is one downloadable file of a desktop client release.
type BrainHubAsset struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

// BrainHubRelease is the newest published client-v release.
type BrainHubRelease struct {
	Tag     string          `json:"tag"`
	Version string          `json:"version"`
	Assets  []BrainHubAsset `json:"assets"`
}

// brainHubReleaseCache keeps the last good release. The zero value is ready to use.
type brainHubReleaseCache struct {
	mu        sync.Mutex
	url       string // empty means brainHubReleasesURL (tests set a fake)
	release   *BrainHubRelease
	hub       *BrainHubRelease // the newest hub-v release, nil when there is none
	fetchedAt time.Time
	failedAt  time.Time
}

// get returns the cached releases (newest client-v and newest hub-v), fetching them when it is older than the TTL. When GitHub fails it returns the
// last good release (stale), or nil if there was never one. The lock makes concurrent callers share one fetch.
func (c *brainHubReleaseCache) get(logger *zap.Logger) (client, hub *BrainHubRelease) {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := time.Now()
	if (c.release != nil || c.hub != nil) && now.Sub(c.fetchedAt) < brainHubReleaseTTL || now.Sub(c.failedAt) < brainHubRetryAfter {
		return c.release, c.hub
	}
	url := c.url
	if url == "" {
		url = brainHubReleasesURL
	}
	// Its own timeout, not the request's: a visitor who leaves must not fail the fetch for everyone.
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	release, hub, err := fetchBrainHubReleases(ctx, url)
	// A fetch that finds only one kind keeps the other one from before. A partial result is kept too.
	if release != nil {
		c.release = release
	}
	if hub != nil {
		c.hub = hub
	}
	if err != nil {
		c.failedAt = now // retry in a minute, not in ten
		logger.Warn("brain hub release lookup failed", zap.Error(err), zap.Bool("serving_stale", c.release != nil || c.hub != nil))
		return c.release, c.hub
	}
	c.fetchedAt = now
	return c.release, c.hub
}

// brainHubMaxPages bounds the GitHub paging: a hub-v release can sit behind many newer client-v releases.
const (
	brainHubPageSize = 100
	brainHubMaxPages = 5
)

type brainHubGitHubRelease struct {
	TagName    string `json:"tag_name"`
	Draft      bool   `json:"draft"`
	Prerelease bool   `json:"prerelease"`
	Assets     []struct {
		Name string `json:"name"`
		URL  string `json:"browser_download_url"`
	} `json:"assets"`
}

func fetchBrainHubReleasePage(ctx context.Context, url string) ([]brainHubGitHubRelease, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "taskai-brain-hub-release")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("github status %d", resp.StatusCode)
	}
	var releases []brainHubGitHubRelease
	if err := json.NewDecoder(io.LimitReader(resp.Body, brainHubMaxBody)).Decode(&releases); err != nil {
		return nil, fmt.Errorf("decode releases: %w", err)
	}
	return releases, nil
}

// fetchBrainHubReleases returns the newest client-v release and the newest hub-v release (nil when there is none).
// It reads pages until it has both or the list ends. Each is picked on its own, so a hub-only answer still gives the
// hub release. When a later page fails it returns what it has together with the error. It fails when there is neither.
func fetchBrainHubReleases(ctx context.Context, url string) (client, hub *BrainHubRelease, err error) {
	pick := func(releases []brainHubGitHubRelease, prefix string) *BrainHubRelease {
		for _, r := range releases {
			if !strings.HasPrefix(r.TagName, prefix) || r.Draft || r.Prerelease {
				continue
			}
			out := &BrainHubRelease{Tag: r.TagName, Version: strings.TrimPrefix(r.TagName, prefix), Assets: []BrainHubAsset{}}
			for _, a := range r.Assets {
				// Only links into this repository's releases reach the page.
				if strings.HasPrefix(a.URL, brainHubAssetsPrefix) {
					out.Assets = append(out.Assets, BrainHubAsset{Name: a.Name, URL: a.URL})
				}
			}
			return out
		}
		return nil
	}
	sep := "?"
	if strings.Contains(url, "?") {
		sep = "&"
	}
	for page := 1; page <= brainHubMaxPages; page++ {
		pageURL := url
		if page > 1 {
			pageURL = fmt.Sprintf("%s%spage=%d", url, sep, page)
		}
		releases, pageErr := fetchBrainHubReleasePage(ctx, pageURL)
		if pageErr != nil {
			if page == 1 {
				return nil, nil, pageErr
			}
			// Keep what the first pages gave, and report the failure so the caller retries soon.
			return client, hub, pageErr
		}
		if client == nil {
			client = pick(releases, "client-v")
		}
		if hub == nil {
			hub = pick(releases, "hub-v")
		}
		if (client != nil && hub != nil) || len(releases) < brainHubPageSize {
			break
		}
	}
	if client == nil && hub == nil {
		return nil, nil, errors.New("no published client-v or hub-v release")
	}
	return client, hub, nil
}

// HandleBrainHubRelease returns the newest Brain Hub desktop client release (GET /api/brain-hub/release, public).
func (s *Server) HandleBrainHubRelease(w http.ResponseWriter, r *http.Request) {
	release, _ := s.brainHubRelease.get(s.logger)
	if release == nil {
		respondError(w, http.StatusBadGateway, "the latest Brain Hub release is not available", "upstream_unavailable")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=600")
	respondJSON(w, http.StatusOK, release)
}

// HandleBrainHubLatest redirects to the newest release file of one platform (GET /api/brain-hub/latest/{platform},
// public). The link stays the same when file names change. When the release or the file is not available, it
// redirects to the releases page. It never redirects anywhere else.
func (s *Server) HandleBrainHubLatest(w http.ResponseWriter, r *http.Request) {
	platform := chi.URLParam(r, "platform")
	// The combined Mac installer has its own release cycle.
	if platform == "hub-mac-dmg" || platform == "hub-mac-dmg-v1" {
		w.Header().Set("Cache-Control", "no-store")
		http.Redirect(w, r, brainHubAssetsPrefix+"mac-install-v1/BrainHub-Mac.dmg", http.StatusFound)
		return
	}
	match, ok := brainHubPlatforms[platform]
	hubFile, isHub := brainHubHubPlatforms[platform]
	if !ok && !isHub {
		respondError(w, http.StatusNotFound, "unknown platform", "not_found")
		return
	}
	release, hub := s.brainHubRelease.get(s.logger)
	if isHub {
		release = hub
		match = func(name string) bool { return name == hubFile }
	}
	target := brainHubReleasesPage
	if release != nil {
		for _, a := range release.Assets {
			if match(a.Name) && strings.HasPrefix(a.URL, brainHubAssetsPrefix) {
				target = a.URL
				break
			}
		}
	}
	// A hub file is fetched by scripts (curl -fL): an HTML page would be saved as the program. Answer 404 instead.
	if isHub && target == brainHubReleasesPage {
		w.Header().Set("Cache-Control", "no-store")
		respondError(w, http.StatusNotFound, "this hub file is not available yet", "not_found")
		return
	}
	// A fallback to the releases page is not cached: the next request may find the file.
	if target == brainHubReleasesPage {
		w.Header().Set("Cache-Control", "no-store")
	} else {
		w.Header().Set("Cache-Control", "public, max-age=300")
	}
	http.Redirect(w, r, target, http.StatusFound)
}
