package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"taskai/internal/db"
	"time"

	"go.uber.org/zap"
)

// SSODirectoryInterval is how often company roles and disabled accounts are re-read.
const SSODirectoryInterval = 5 * time.Minute

// directoryUser is the part of an Authentik user that TaskAI needs. Uid is the
// value Authentik sends as the OIDC subject in hashed_user_id mode.
type directoryUser struct {
	UID      string `json:"uid"`
	Email    string `json:"email"`
	Name     string `json:"name"`
	IsActive bool   `json:"is_active"`
	Groups   []struct {
		Name string `json:"name"`
	} `json:"groups_obj"`
	Attributes struct {
		Avatar string `json:"avatar"` // the Hub picture, as the SSO picture claim sends it
	} `json:"attributes"`
}

func (h *SSO) isAdmin(u directoryUser) bool {
	for _, g := range u.Groups {
		if g.Name == h.cfg.AdminGroup {
			return true
		}
	}
	return false
}

// fetchDirectory reads every user from the Authentik API with a read-only token.
func (h *SSO) fetchDirectory(ctx context.Context, token string) (map[string]directoryUser, error) {
	issuer, err := url.Parse(h.cfg.Issuer)
	if err != nil {
		return nil, err
	}
	users := map[string]directoryUser{}
	for page := 1; page <= 50; page++ {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet,
			fmt.Sprintf("%s://%s/api/v3/core/users/?page_size=100&page=%d", issuer.Scheme, issuer.Host, page), nil)
		if err != nil {
			return nil, err
		}
		req.Header.Set("Authorization", "Bearer "+token)
		resp, err := h.client.Do(req)
		if err != nil {
			return nil, err
		}
		var body struct {
			Pagination struct {
				Next int `json:"next"`
			} `json:"pagination"`
			Results []directoryUser `json:"results"`
		}
		if resp.StatusCode != http.StatusOK {
			resp.Body.Close()
			return nil, fmt.Errorf("directory page %d: status %d", page, resp.StatusCode)
		}
		err = json.NewDecoder(io.LimitReader(resp.Body, 8<<20)).Decode(&body)
		resp.Body.Close()
		if err != nil {
			return nil, fmt.Errorf("directory page %d: %w", page, err)
		}
		for _, u := range body.Results {
			if u.UID != "" {
				users[u.UID] = u
			}
		}
		if body.Pagination.Next == 0 {
			return users, nil
		}
	}
	return nil, errors.New("directory has too many pages")
}

// SyncDirectory applies the current SSO state to every linked account. If the
// directory cannot be read it changes nothing, so an outage never removes people.
func (h *SSO) SyncDirectory(ctx context.Context, token string) error {
	directory, err := h.fetchDirectory(ctx, token)
	if err != nil {
		return err
	}
	if len(directory) == 0 {
		return errors.New("directory returned no users")
	}
	members, err := h.server.db.ListSSOMembers(ctx)
	if err != nil {
		return err
	}
	// Each member is updated on its own; one failure does not stop the others.
	var errs []error
	for _, m := range members {
		u, found := directory[m.Subject]
		if _, ok := h.companyEmail(u.Email); !found || !u.IsActive || !ok {
			removed, err := h.server.db.RemoveSSOMember(ctx, h.cfg.TeamID, m.UserID)
			if err != nil {
				errs = append(errs, err)
			} else if removed && h.server.collabManager != nil {
				h.server.collabManager.DisconnectUser(m.UserID) // open sockets skip later access checks
			}
			continue
		}
		if err := h.server.db.SetSSOCompanyRole(ctx, h.cfg.TeamID, m.UserID, h.isAdmin(u)); err != nil {
			errs = append(errs, err)
		}
	}
	// Every active company member gets an account and company access before
	// their first sign-in, matched by subject exactly as sign-in does.
	linked := make(map[string]bool, len(members))
	for _, m := range members {
		linked[m.Subject] = true
	}
	for _, u := range directory {
		email, ok := h.companyEmail(u.Email)
		if u.UID == "" || linked[u.UID] || !ok || !u.IsActive {
			continue
		}
		profile := db.SSOProfile{Subject: u.UID, Email: email, Name: strings.TrimSpace(u.Name), Picture: h.safePicture(u.Attributes.Avatar), Admin: h.isAdmin(u)}
		_, _, err := h.server.db.ResolveSSOUser(ctx, profile, h.cfg.TeamID)
		switch {
		case errors.Is(err, db.ErrSSOAccountDeleted):
			// deleted in TaskAI on purpose: stays deleted
		case errors.Is(err, db.ErrSSOEmailTaken):
			h.server.logger.Warn("SSO member not created: a local account already uses the email", zap.String("email", email))
		case err != nil:
			errs = append(errs, err)
		}
	}
	return errors.Join(errs...)
}

// RunDirectorySync repeats SyncDirectory until ctx ends.
func (h *SSO) RunDirectorySync(ctx context.Context, token string) {
	ticker := time.NewTicker(SSODirectoryInterval)
	defer ticker.Stop()
	for {
		syncCtx, cancel := context.WithTimeout(ctx, time.Minute)
		if err := h.SyncDirectory(syncCtx, token); err != nil {
			h.server.logger.Warn("SSO directory sync incomplete; it repeats in 5 minutes", zap.Error(err))
		}
		cancel()
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
