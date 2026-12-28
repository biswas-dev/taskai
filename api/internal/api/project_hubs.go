package api

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
)

const hubHistorySeconds = 30 * 24 * 60 * 60

var validHubName = regexp.MustCompile(`^[\pL\pN\pM._ ()'’-]{1,128}$`)
var hubAlias = regexp.MustCompile("^[a-f0-9]{12}$")

type projectHub struct {
	Name     string `json:"name"`
	Member   string `json:"member"`
	LastSeen int64  `json:"last_seen"`
}

type hubCheckin struct {
	Alias string `json:"alias"`
	Name  string `json:"name"`
}

func readHubCheckin(w http.ResponseWriter, r *http.Request) (hubCheckin, bool) {
	var input hubCheckin
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024))
	dec.DisallowUnknownFields()
	if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF || !hubAlias.MatchString(input.Alias) || !validHubName.MatchString(input.Name) || strings.TrimSpace(input.Name) == "" {
		respondError(w, 400, "invalid Hub alias", "invalid_input")
		return input, false
	}
	return input, true
}

// A link to a private project must not silently follow a change to team-wide access.
func (s *Server) HandleProjectHubs(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	ctx := r.Context()
	uid, ok := GetUserID(r)
	if !ok {
		respondError(w, 401, "authentication required", "unauthorized")
		return
	}
	pid, e := strconv.ParseInt(chi.URLParam(r, "projectId"), 10, 64)
	team, err := strconv.ParseInt(r.URL.Query().Get("team_id"), 10, 64)
	if e != nil || pid <= 0 || err != nil || team < 0 {
		respondError(w, 400, "invalid project or team", "invalid_input")
		return
	}
	failure := func() { respondError(w, 500, "Hub directory unavailable", "internal_error") }
	var member int64
	err = s.db.QueryRowContext(ctx, `SELECT m.id FROM project_members m JOIN projects p ON p.id=m.project_id
 WHERE m.project_id=$1 AND m.user_id=$2 AND (CASE WHEN p.shared_with_team THEN p.team_id ELSE 0 END)=$3
 AND (NOT p.shared_with_team OR EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id=p.team_id AND tm.user_id=m.user_id AND tm.status='active'))`, pid, uid, team).Scan(&member)
	if errors.Is(err, sql.ErrNoRows) {
		respondError(w, 403, "access denied", "forbidden")
		return
	}
	if err != nil {
		failure()
		return
	}
	now := time.Now().Unix()
	cutoff := now - 300
	if r.Method == http.MethodPut {
		input, valid := readHubCheckin(w, r)
		if !valid {
			return
		}
		tx, err := s.db.BeginTx(ctx, nil)
		if err != nil {
			failure()
			return
		}
		defer tx.Rollback() //nolint:errcheck
		// SQLite serializes writes. PostgreSQL needs a per-member lock for the cap.
		if s.db.Driver != "sqlite" {
			if err := tx.QueryRowContext(ctx, "SELECT id FROM project_members WHERE id=$1 FOR UPDATE", member).Scan(&member); err != nil {
				failure()
				return
			}
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM project_hubs WHERE last_seen<$1`, now-hubHistorySeconds); err != nil {
			failure()
			return
		}
		// Offline history must not block a new check-in at the 64-Hub limit.
		if _, err := tx.ExecContext(ctx, `DELETE FROM project_hubs WHERE member_id=$1
 AND NOT EXISTS (SELECT 1 FROM project_hubs WHERE member_id=$1 AND audience=$3 AND alias=$4)
 AND (SELECT count(*) FROM project_hubs WHERE member_id=$1)>=64
 AND (audience,alias) IN (SELECT audience,alias FROM project_hubs WHERE member_id=$1 AND last_seen<$2 ORDER BY last_seen LIMIT 1)`, member, cutoff, team, input.Alias); err != nil {
			failure()
			return
		}
		res, err := tx.ExecContext(ctx, `INSERT INTO project_hubs(member_id,audience,alias,last_seen,hub_name)
 SELECT $1,$2,$3,$4,$5 WHERE (SELECT count(*) FROM project_hubs WHERE member_id=$1 AND (audience<>$2 OR alias<>$3))<64
 ON CONFLICT(member_id,audience,alias) DO UPDATE SET last_seen=excluded.last_seen,hub_name=excluded.hub_name`, member, team, input.Alias, now, input.Name)
		if err != nil {
			failure()
			return
		}
		n, err := res.RowsAffected()
		if err != nil {
			failure()
			return
		}
		if n == 0 {
			respondError(w, 429, "Hub limit reached", "rate_limited")
			return
		}
		if tx.Commit() != nil {
			failure()
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	rows, err := s.db.QueryContext(ctx, `SELECT h.hub_name,COALESCE(NULLIF(u.name,''),'Member'),h.last_seen
 FROM project_hubs h JOIN project_members m ON m.id=h.member_id JOIN users u ON u.id=m.user_id
 WHERE m.project_id=$1 AND h.audience=$2 AND h.last_seen>=$3
 AND (h.audience=0 OR EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id=h.audience AND tm.user_id=m.user_id AND tm.status='active')) ORDER BY 2,h.hub_name`, pid, team, cutoff)
	if err != nil {
		failure()
		return
	}
	defer rows.Close()
	out := []projectHub{}
	for rows.Next() {
		var h projectHub
		if rows.Scan(&h.Name, &h.Member, &h.LastSeen) != nil {
			failure()
			return
		}
		out = append(out, h)
	}
	if rows.Err() != nil {
		failure()
		return
	}
	respondJSON(w, 200, out)
}

// HandleMyHubs never returns other members or the per-project aliases.
func (s *Server) HandleMyHubs(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	uid, ok := GetUserID(r)
	if !ok {
		respondError(w, 401, "authentication required", "unauthorized")
		return
	}
	now := time.Now().Unix()
	if r.Method == http.MethodPut {
		s.checkInAccountHub(w, r, uid, now)
		return
	}
	rows, err := s.db.QueryContext(r.Context(), `SELECT hub_name,0,'',last_seen FROM account_hubs WHERE user_id=$1 AND last_seen>=$2
 UNION ALL
 SELECT h.hub_name,p.id,p.name,h.last_seen
 FROM project_members m JOIN project_hubs h ON h.member_id=m.id JOIN projects p ON p.id=m.project_id
 WHERE m.user_id=$1 AND h.last_seen>=$2
 AND h.audience=(CASE WHEN p.shared_with_team THEN p.team_id ELSE 0 END)
 AND (NOT p.shared_with_team OR EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id=p.team_id AND tm.user_id=m.user_id AND tm.status='active'))
 ORDER BY 4 DESC,1,2`, uid, now-hubHistorySeconds)
	failure := func() { respondError(w, 500, "Hub directory unavailable", "internal_error") }
	if err != nil {
		failure()
		return
	}
	defer rows.Close()
	type checkin struct {
		Online    bool   `json:"online"`
		Name      string `json:"name"`
		ProjectID int64  `json:"project_id"`
		Project   string `json:"project"`
		LastSeen  int64  `json:"last_seen"`
	}
	out := []checkin{}
	for rows.Next() {
		var h checkin
		if rows.Scan(&h.Name, &h.ProjectID, &h.Project, &h.LastSeen) != nil {
			failure()
			return
		}
		h.Online = h.LastSeen >= now-300
		out = append(out, h)
	}
	if rows.Err() != nil {
		failure()
		return
	}
	respondJSON(w, 200, out)
}

func (s *Server) checkInAccountHub(w http.ResponseWriter, r *http.Request, uid, now int64) {
	input, valid := readHubCheckin(w, r)
	if !valid {
		return
	}
	ctx := r.Context()
	fail := func() { respondError(w, 500, "Hub directory unavailable", "internal_error") }
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		fail()
		return
	}
	defer tx.Rollback() //nolint:errcheck
	if s.db.Driver != "sqlite" {
		var owner int64
		if err := tx.QueryRowContext(ctx, "SELECT id FROM users WHERE id=$1 FOR UPDATE", uid).Scan(&owner); err != nil {
			fail()
			return
		}
	}
	if _, err = tx.ExecContext(ctx, `DELETE FROM account_hubs WHERE last_seen<$1`, now-hubHistorySeconds); err != nil {
		fail()
		return
	}
	if _, err = tx.ExecContext(ctx, `DELETE FROM account_hubs WHERE user_id=$1
 AND NOT EXISTS (SELECT 1 FROM account_hubs WHERE user_id=$1 AND alias=$2)
 AND (SELECT count(*) FROM account_hubs WHERE user_id=$1)>=64
 AND alias=(SELECT alias FROM account_hubs WHERE user_id=$1 AND last_seen<$3 ORDER BY last_seen LIMIT 1)`, uid, input.Alias, now-300); err != nil {
		fail()
		return
	}
	result, err := tx.ExecContext(ctx, `INSERT INTO account_hubs(user_id,alias,hub_name,last_seen)
 SELECT $1,$2,$3,$4 WHERE (SELECT count(*) FROM account_hubs WHERE user_id=$1 AND alias<>$2)<64
 ON CONFLICT(user_id,alias) DO UPDATE SET last_seen=excluded.last_seen,hub_name=excluded.hub_name`, uid, input.Alias, input.Name, now)
	if err != nil {
		fail()
		return
	}
	n, err := result.RowsAffected()
	if err != nil {
		fail()
		return
	}
	if n == 0 {
		respondError(w, 429, "Hub limit reached", "rate_limited")
		return
	}
	if tx.Commit() != nil {
		fail()
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
