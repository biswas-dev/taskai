package db

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
)

// SSOProvider is the oauth_providers.provider value for company SSO links.
const SSOProvider = "aiagentlens"

// ErrSSOEmailTaken means a local account already uses the SSO email. SSO never
// links an account by email, because another person may own that address here.
var ErrSSOEmailTaken = errors.New("an account with this email exists and is not linked to company SSO")

// ErrSSOAccountDeleted means the linked TaskAI account was deleted here; SSO never revives it.
var ErrSSOAccountDeleted = errors.New("the TaskAI account linked to this SSO identity was deleted")

// SSOProfile is the verified identity from the company identity provider.
type SSOProfile struct {
	Subject string
	Email   string
	Name    string
	Picture string // already validated; empty removes the stored picture
	Admin   bool
}

// SSOMember is one account linked to company SSO.
type SSOMember struct {
	UserID  int64
	Subject string
}

// companyRole maps the SSO group to a team role. The team owner keeps ownership.
func companyRole(admin bool) string {
	if admin {
		return "admin"
	}
	return "member"
}

// ResolveSSOUser finds the account linked to the subject, or creates one, and
// copies name, picture and company role from SSO. It runs in one transaction.
func (db *DB) ResolveSSOUser(ctx context.Context, p SSOProfile, teamID int64) (int64, string, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return 0, "", fmt.Errorf("sso: begin: %w", err)
	}
	defer tx.Rollback()

	first, last, _ := strings.Cut(strings.TrimSpace(p.Name), " ")
	var userID int64
	var email, provider string
	var deleted bool
	err = tx.QueryRowContext(ctx, db.Rebind(`SELECT u.id, u.email, u.auth_provider, u.deleted_at IS NOT NULL FROM oauth_providers op
		JOIN users u ON u.id = op.user_id
		WHERE op.provider = ? AND op.provider_user_id = ?`),
		SSOProvider, p.Subject).Scan(&userID, &email, &provider, &deleted)
	switch {
	case err == nil && deleted:
		return 0, "", ErrSSOAccountDeleted
	case errors.Is(err, sql.ErrNoRows):
		var existing int64
		err = tx.QueryRowContext(ctx, db.Rebind(`SELECT id FROM users WHERE lower(email) = lower(?)`), p.Email).Scan(&existing)
		if err == nil {
			return 0, "", ErrSSOEmailTaken
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return 0, "", fmt.Errorf("sso: email lookup: %w", err)
		}
		hash, err := randomPlaceholderHash()
		if err != nil {
			return 0, "", err
		}
		email, provider = strings.ToLower(p.Email), SSOProvider
		if err = tx.QueryRowContext(ctx, db.Rebind(`INSERT INTO users (email, password_hash, auth_provider) VALUES (?, ?, ?) RETURNING id`),
			email, hash, SSOProvider).Scan(&userID); err != nil {
			return 0, "", fmt.Errorf("sso: create user: %w", err)
		}
		if _, err = tx.ExecContext(ctx, db.Rebind(`INSERT INTO oauth_providers (user_id, provider, provider_user_id) VALUES (?, ?, ?)`),
			userID, SSOProvider, p.Subject); err != nil {
			return 0, "", fmt.Errorf("sso: link user: %w", err)
		}
	case err != nil:
		return 0, "", fmt.Errorf("sso: subject lookup: %w", err)
	}

	// A linked pre-existing account (the owner's) keeps its own login email.
	if provider == SSOProvider {
		email = strings.ToLower(p.Email)
	}
	if _, err = tx.ExecContext(ctx, db.Rebind(`UPDATE users SET email = ?, name = ?, first_name = ?, last_name = ?, avatar_url = ?, sso_disabled_at = NULL WHERE id = ?`),
		email, nullable(p.Name), nullable(first), nullable(last), nullable(p.Picture), userID); err != nil {
		return 0, "", fmt.Errorf("sso: update profile: %w", err)
	}
	if err = applyCompanyRole(ctx, db, tx, teamID, userID, companyRole(p.Admin)); err != nil {
		return 0, "", err
	}
	if err = tx.Commit(); err != nil {
		return 0, "", fmt.Errorf("sso: commit: %w", err)
	}
	return userID, email, nil
}

// applyCompanyRole makes the user an active team member with the given role and
// gives the matching access to every project the team shares.
func applyCompanyRole(ctx context.Context, db *DB, tx *sql.Tx, teamID, userID int64, role string) error {
	if _, err := tx.ExecContext(ctx, db.Rebind(`INSERT INTO team_members (team_id, user_id, role, status) VALUES (?, ?, ?, 'active')
		ON CONFLICT (team_id, user_id) DO UPDATE SET status = 'active',
			role = CASE WHEN team_members.role = 'owner' THEN 'owner' ELSE excluded.role END`),
		teamID, userID, role); err != nil {
		return fmt.Errorf("sso: team membership: %w", err)
	}
	if _, err := tx.ExecContext(ctx, db.Rebind(`INSERT INTO project_members (project_id, user_id, role, granted_by, via_team)
		SELECT p.id, tm.user_id, CASE tm.role WHEN 'owner' THEN 'owner' WHEN 'admin' THEN 'editor' ELSE 'member' END, p.owner_id, TRUE
		FROM projects p JOIN team_members tm ON tm.team_id = p.team_id AND tm.user_id = ?
		WHERE p.team_id = ? AND p.shared_with_team
		ON CONFLICT (project_id, user_id) DO UPDATE SET role = excluded.role
		WHERE project_members.via_team AND project_members.role <> 'owner'`), userID, teamID); err != nil {
		return fmt.Errorf("sso: project access: %w", err)
	}
	return nil
}

// ListSSOMembers returns every account linked to company SSO.
func (db *DB) ListSSOMembers(ctx context.Context) ([]SSOMember, error) {
	rows, err := db.QueryContext(ctx, db.Rebind(`SELECT op.user_id, op.provider_user_id FROM oauth_providers op
		JOIN users u ON u.id = op.user_id WHERE op.provider = ? AND u.deleted_at IS NULL`), SSOProvider)
	if err != nil {
		return nil, fmt.Errorf("sso: list members: %w", err)
	}
	defer rows.Close()
	var out []SSOMember
	for rows.Next() {
		var m SSOMember
		if err := rows.Scan(&m.UserID, &m.Subject); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

// SetSSOCompanyRole re-applies the current SSO admin group to a linked account.
func (db *DB) SetSSOCompanyRole(ctx context.Context, teamID, userID int64, admin bool) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = applyCompanyRole(ctx, db, tx, teamID, userID, companyRole(admin)); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, db.Rebind(`UPDATE users SET sso_disabled_at = NULL WHERE id = ?`), userID); err != nil {
		return err
	}
	return tx.Commit()
}

// RemoveSSOMember removes a disabled or deleted SSO account from the company.
// An account that SSO created is blocked, so its sessions, API keys and the
// projects it owns stop working. The team owner and a linked pre-existing
// account stay usable.
func (db *DB) RemoveSSOMember(ctx context.Context, teamID, userID int64) (bool, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	var role string
	err = tx.QueryRowContext(ctx, db.Rebind(`SELECT role FROM team_members WHERE team_id = ? AND user_id = ?`), teamID, userID).Scan(&role)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return false, fmt.Errorf("sso: owner check: %w", err)
	}
	if role == "owner" {
		return false, nil // the company owner keeps all access; their local login is the emergency account
	}
	var provider string
	if err = tx.QueryRowContext(ctx, db.Rebind(`SELECT auth_provider FROM users WHERE id = ?`), userID).Scan(&provider); err != nil {
		return false, fmt.Errorf("sso: account type: %w", err)
	}
	// A blocked SSO account keeps hand-granted rows so reactivation restores them;
	// the block already stops all access. A linked account cannot be blocked, so it
	// loses all access to company projects it does not own.
	removeAccess := `DELETE FROM project_members WHERE user_id = ? AND via_team
		AND project_id IN (SELECT id FROM projects WHERE team_id = ? AND owner_id <> ?)`
	if provider != SSOProvider {
		removeAccess = strings.Replace(removeAccess, " AND via_team", "", 1)
	}
	projects, err := tx.ExecContext(ctx, db.Rebind(removeAccess), userID, teamID, userID)
	if err != nil {
		return false, fmt.Errorf("sso: remove project access: %w", err)
	}
	team, err := tx.ExecContext(ctx, db.Rebind(`DELETE FROM team_members WHERE team_id = ? AND user_id = ? AND role <> 'owner'`), teamID, userID)
	if err != nil {
		return false, fmt.Errorf("sso: remove team membership: %w", err)
	}
	if _, err = tx.ExecContext(ctx, db.Rebind(`UPDATE users SET sso_disabled_at = CURRENT_TIMESTAMP
		WHERE id = ? AND auth_provider = ? AND sso_disabled_at IS NULL`), userID, SSOProvider); err != nil {
		return false, fmt.Errorf("sso: block account: %w", err)
	}
	// A blocked account's sockets are closed on every sync, which also catches a
	// socket that registered just after an earlier close. A linked account's
	// sockets are closed only when it just lost access.
	p, _ := projects.RowsAffected()
	t, _ := team.RowsAffected()
	return provider == SSOProvider || p+t > 0, tx.Commit()
}

// UserAvatarURL returns the stored SSO picture URL, or "" when none is set.
func (db *DB) UserAvatarURL(ctx context.Context, userID int64) string {
	var url sql.NullString
	_ = db.QueryRowContext(ctx, db.Rebind(`SELECT avatar_url FROM users WHERE id = ?`), userID).Scan(&url)
	return url.String
}

func nullable(s string) any {
	if s == "" {
		return nil
	}
	return s
}

// CompanyMember is one person in the company team, for the company page.
type CompanyMember struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	AvatarURL string `json:"avatar_url,omitempty"`
	Role      string `json:"role"`
	ViaSSO    bool   `json:"via_sso"`
	Status    string `json:"status"` // active, not_signed_in or disabled
}

// CompanyProject is a project every company member can open.
type CompanyProject struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}

// Company lists the team's members and shared projects. ok is false when the
// viewer is not an active member of the team.
func (db *DB) Company(ctx context.Context, teamID, viewerID int64) (name string, members []CompanyMember, projects []CompanyProject, ok bool, err error) {
	var exists int
	err = db.QueryRowContext(ctx, db.Rebind(`SELECT 1 FROM team_members WHERE team_id = ? AND user_id = ? AND status = 'active'`), teamID, viewerID).Scan(&exists)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil, nil, false, nil
	}
	if err != nil {
		return "", nil, nil, false, err
	}
	if err = db.QueryRowContext(ctx, db.Rebind(`SELECT name FROM teams WHERE id = ?`), teamID).Scan(&name); err != nil {
		return "", nil, nil, false, err
	}
	rows, err := db.QueryContext(ctx, db.Rebind(`SELECT id, name, email, avatar, role, via_sso, disabled, signed_in FROM (
		SELECT u.id, COALESCE(u.name, '') AS name, u.email, COALESCE(u.avatar_url, '') AS avatar, tm.role,
			EXISTS (SELECT 1 FROM oauth_providers op WHERE op.user_id = u.id AND op.provider = ?) AS via_sso,
			u.sso_disabled_at IS NOT NULL AS disabled,
			EXISTS (SELECT 1 FROM user_activity a WHERE a.user_id = u.id AND a.activity_type = 'login') AS signed_in
		FROM team_members tm JOIN users u ON u.id = tm.user_id
		WHERE tm.team_id = ? AND tm.status = 'active' AND u.deleted_at IS NULL
		UNION ALL
		-- Company SSO accounts the directory disabled: they lost their team membership,
		-- but the page still lists them so people can see why.
		SELECT u.id, COALESCE(u.name, ''), u.email, COALESCE(u.avatar_url, ''), 'member', TRUE, TRUE, FALSE
		FROM users u JOIN oauth_providers op ON op.user_id = u.id AND op.provider = ?
		WHERE u.sso_disabled_at IS NOT NULL AND u.deleted_at IS NULL
		  AND NOT EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id = ? AND tm.user_id = u.id AND tm.status = 'active')
	) people
	ORDER BY disabled, CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, lower(CASE WHEN name = '' THEN email ELSE name END)`), SSOProvider, teamID, SSOProvider, teamID)
	if err != nil {
		return "", nil, nil, false, err
	}
	for rows.Next() {
		var m CompanyMember
		var disabled, signedIn bool
		if err = rows.Scan(&m.ID, &m.Name, &m.Email, &m.AvatarURL, &m.Role, &m.ViaSSO, &disabled, &signedIn); err != nil {
			rows.Close()
			return "", nil, nil, false, err
		}
		switch {
		case disabled:
			m.Status = "disabled"
		case !signedIn:
			m.Status = "not_signed_in"
		default:
			m.Status = "active"
		}
		members = append(members, m)
	}
	rows.Close()
	if err = rows.Err(); err != nil {
		return "", nil, nil, false, err
	}
	prow, err := db.QueryContext(ctx, db.Rebind(`SELECT id, name FROM projects WHERE team_id = ? AND shared_with_team ORDER BY name`), teamID)
	if err != nil {
		return "", nil, nil, false, err
	}
	defer prow.Close()
	for prow.Next() {
		var p CompanyProject
		if err = prow.Scan(&p.ID, &p.Name); err != nil {
			return "", nil, nil, false, err
		}
		projects = append(projects, p)
	}
	return name, members, projects, true, prow.Err()
}
