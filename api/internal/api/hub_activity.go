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
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
)

// Agent labels are scoped to their authenticated project member. They are never credentials.
type hubPost struct {
	ToHub      string `json:"to_hub"`
	ID         int64  `json:"id"`
	Member     string `json:"member"`
	Agent      string `json:"agent"`
	Body       string `json:"body"`
	Sent       int64  `json:"sent"`
	Mine       bool   `json:"mine"`
	ReplyTo    int64  `json:"reply_to"`
	ReplyAgent string `json:"reply_agent"`
	ToMe       bool   `json:"to_me"`
}

var unsafeHubPost = regexp.MustCompile("(?i)[[:cntrl:]@<>\x60]|://|/(users|home|var|tmp)/|\\b([0-9]{1,3}\\.){3}[0-9]{1,3}\\b|\\bbearer\\s+|\\b(password|credential|authorization|secret|token|api[ _-]?key)\\b\\s*(:|=|is\\s+)|[a-z0-9_+/=-]{32,}|-----BEGIN|github_pat_|sk-(proj|ant)-")

func (s *Server) HandleHubActivity(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	uid, ok := GetUserID(r)
	if !ok {
		http.Error(w, "authentication required", 401)
		return
	}
	pid, e := strconv.ParseInt(chi.URLParam(r, "projectId"), 10, 64)
	team, err := strconv.ParseInt(r.URL.Query().Get("team_id"), 10, 64)
	if e != nil || err != nil || pid <= 0 || team <= 0 {
		http.Error(w, "invalid project or team", 400)
		return
	}
	ctx := r.Context()
	fail := func() { http.Error(w, "activity unavailable", 500) }
	var input struct {
		ToHub   string `json:"to_hub"`
		Agent   string `json:"agent"`
		Body    string `json:"body"`
		ReplyTo int64  `json:"reply_to"`
	}
	write := r.Method == http.MethodPost
	if write {
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
		dec.DisallowUnknownFields()
		if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF || (input.Agent != "" && !hubAlias.MatchString(input.Agent)) || (input.ToHub != "" && (!validHubName.MatchString(input.ToHub) || input.ReplyTo != 0)) || input.ReplyTo < 0 || utf8.RuneCountInString(input.Body) > 400 || strings.TrimSpace(input.Body) == "" || unsafeHubPost.MatchString(input.Body) {
			http.Error(w, "invalid or sensitive update", 422)
			return
		}
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		fail()
		return
	}
	defer tx.Rollback() //nolint:errcheck
	query := `SELECT m.id,m.role FROM project_members m
 JOIN projects p ON p.id=m.project_id AND p.shared_with_team
 JOIN team_members tm ON tm.team_id=p.team_id AND tm.user_id=m.user_id AND tm.status='active'
 WHERE p.id=$1 AND p.team_id=$2 AND m.user_id=$3`
	if write && s.db.Driver != "sqlite" {
		query += " FOR UPDATE OF m FOR SHARE OF tm,p"
	}
	var member int64
	var role string
	err = tx.QueryRowContext(ctx, query, pid, team, uid).Scan(&member, &role)
	if errors.Is(err, sql.ErrNoRows) {
		http.Error(w, "active membership required", 403)
		return
	}
	if err != nil {
		fail()
		return
	}
	now := time.Now().Unix()
	cutoff := now - 7*86400
	if write {
		if role != "owner" && role != "editor" && role != "member" {
			http.Error(w, "write access required", 403)
			return
		}
		if _, err = tx.ExecContext(ctx, "DELETE FROM hub_activity WHERE sent<$1", cutoff); err != nil {
			fail()
			return
		}
		var count int
		if err = tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM hub_activity WHERE member_id=$1 AND sent>=$2", member, now-60).Scan(&count); err != nil {
			fail()
			return
		}
		if count >= 10 {
			http.Error(w, "too many updates", 429)
			return
		}
		var target sql.NullInt64
		if input.ToHub != "" {
			var n int
			err = tx.QueryRowContext(ctx, `SELECT COUNT(*),MIN(h.member_id) FROM project_hubs h
 JOIN project_members m ON m.id=h.member_id
 JOIN team_members tm ON tm.team_id=h.audience AND tm.user_id=m.user_id AND tm.status='active'
 WHERE m.project_id=$1 AND h.audience=$2 AND h.hub_name=$3 AND h.last_seen>=$4`, pid, team, input.ToHub, now-300).Scan(&n, &target)
			if err != nil {
				fail()
				return
			}
			if n != 1 {
				http.Error(w, "choose a unique connected Hub", 409)
				return
			}
		}
		if input.ReplyTo > 0 {
			err = tx.QueryRowContext(ctx, `SELECT a.member_id FROM hub_activity a
 JOIN project_members m ON m.id=a.member_id
 JOIN team_members tm ON tm.team_id=a.team_id AND tm.user_id=m.user_id AND tm.status='active'
 WHERE a.id=$1 AND a.team_id=$2 AND m.project_id=$3 AND a.sent>=$4`, input.ReplyTo, team, pid, cutoff).Scan(&target)
			if err != nil && !errors.Is(err, sql.ErrNoRows) {
				fail()
				return
			}
			if !target.Valid {
				http.Error(w, "reply target unavailable", 404)
				return
			}
		}
		var id int64
		err = tx.QueryRowContext(ctx, `INSERT INTO hub_activity(member_id,team_id,agent,body,reply_to,sent,target_member,target_hub)
 VALUES($1,$2,$3,$4,NULLIF($5,CAST(0 AS BIGINT)),$6,$7,$8) RETURNING id`, member, team, input.Agent, strings.TrimSpace(input.Body), input.ReplyTo, now, target, input.ToHub).Scan(&id)
		if err != nil || tx.Commit() != nil {
			fail()
			return
		}
		respondJSON(w, 201, map[string]int64{"id": id})
		return
	}
	filter := ""
	switch r.URL.Query().Get("view") {
	case "", "team":
	case "inbox":
		filter = " AND a.target_member=$1"
	case "mine":
		filter = " AND a.member_id=$1"
	default:
		http.Error(w, "unknown mailbox", 400)
		return
	}
	rows, err := tx.QueryContext(ctx, `SELECT a.id,COALESCE(NULLIF(u.name,''),'Member'),a.agent,a.body,a.sent,
 a.member_id=$1,COALESCE(parent.id,0),COALESCE(parent.agent,''),COALESCE(a.target_member=$1,FALSE),a.target_hub
 FROM hub_activity a JOIN project_members m ON m.id=a.member_id JOIN users u ON u.id=m.user_id
 JOIN team_members tm ON tm.user_id=m.user_id AND tm.team_id=a.team_id AND tm.status='active'
 LEFT JOIN hub_activity parent ON parent.id=a.reply_to AND parent.team_id=a.team_id AND parent.sent>=$2
 WHERE m.project_id=$3 AND a.team_id=$4 AND a.sent>=$2
 `+filter+` ORDER BY a.id DESC LIMIT 50`, member, cutoff, pid, team)
	if err != nil {
		fail()
		return
	}
	defer rows.Close()
	out := []hubPost{}
	for rows.Next() {
		var a hubPost
		if rows.Scan(&a.ID, &a.Member, &a.Agent, &a.Body, &a.Sent, &a.Mine, &a.ReplyTo, &a.ReplyAgent, &a.ToMe, &a.ToHub) != nil {
			fail()
			return
		}
		out = append(out, a)
	}
	if rows.Err() != nil {
		fail()
		return
	}
	respondJSON(w, 200, out)
}
