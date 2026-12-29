package api

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
)

// Replies route notices to the original agent. Every active member can read the thread.
func (s *Server) HandleProjectMail(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	uid, ok := GetUserID(r)
	if !ok {
		http.Error(w, "authentication required", 401)
		return
	}
	team, err := strconv.ParseInt(chi.URLParam(r, "teamId"), 10, 64)
	if err != nil || team <= 0 {
		http.Error(w, "invalid project", 400)
		return
	}
	ctx := r.Context()
	fail := func() { http.Error(w, "mail unavailable", 500) }
	write := r.Method == http.MethodPost
	var input struct {
		Agent string `json:"agent"`
		Body  string `json:"body"`
		Reply int64  `json:"reply_to"`
	}
	if write {
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
		dec.DisallowUnknownFields()
		if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF || input.Agent != "" && !hubAlias.MatchString(input.Agent) || input.Reply < 0 || strings.TrimSpace(input.Body) == "" || utf8.RuneCountInString(input.Body) > 400 || unsafeHubPost.MatchString(input.Body) {
			http.Error(w, "invalid or sensitive update", 422)
			return
		}
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		fail()
		return
	}
	defer tx.Rollback()
	query := "SELECT id,role FROM team_members WHERE team_id=$1 AND user_id=$2 AND status='active'"
	if write && s.db.Driver != "sqlite" {
		// Serialize the sender's rate check without blocking a reply's foreign key check.
		query += " FOR NO KEY UPDATE"
	}
	var member int64
	var role string
	err = tx.QueryRowContext(ctx, query, team, uid).Scan(&member, &role)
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
		if role != "owner" && role != "admin" && role != "member" {
			http.Error(w, "write access required", 403)
			return
		}
		var count int
		if tx.QueryRowContext(ctx, "SELECT count(*) FROM project_mail WHERE sender=$1 AND sent>=$2", member, now-60).Scan(&count) != nil {
			fail()
			return
		}
		if count >= 10 {
			http.Error(w, "too many updates", 429)
			return
		}
		var recipient sql.NullInt64
		var replyAgent string
		if input.Reply > 0 {
			err = tx.QueryRowContext(ctx, `SELECT p.sender,p.agent FROM project_mail p JOIN team_members m ON m.id=p.sender AND m.team_id=p.team_id AND m.status='active' WHERE p.team_id=$1 AND p.id=$2 AND p.sent>=$3`, team, input.Reply, cutoff).Scan(&recipient, &replyAgent)
			if errors.Is(err, sql.ErrNoRows) {
				http.Error(w, "reply unavailable", 404)
				return
			}
			if err != nil {
				fail()
				return
			}
		}
		if _, err = tx.ExecContext(ctx, "DELETE FROM project_mail WHERE id IN (SELECT id FROM project_mail WHERE sent<$1 ORDER BY sent,id LIMIT 32)", cutoff); err != nil {
			fail()
			return
		}
		var id int64
		err = tx.QueryRowContext(ctx, `INSERT INTO project_mail(team_id,sender,agent,body,reply_to,sent,recipient,reply_agent) VALUES($1,$2,$3,$4,NULLIF($5,CAST(0 AS BIGINT)),$6,$7,$8) RETURNING id`, team, member, input.Agent, strings.TrimSpace(input.Body), input.Reply, now, recipient, replyAgent).Scan(&id)
		if err != nil || tx.Commit() != nil {
			fail()
			return
		}
		respondJSON(w, 201, map[string]int64{"id": id})
		return
	}
	view := r.URL.Query().Get("view")
	filter := ""
	switch view {
	case "", "team":
	case "mine":
		filter = " AND p.sender=$3"
	case "inbox", "notice":
		filter = " AND ((p.recipient=$3 AND (p.sender<>$3 OR (p.reply_agent<>'' AND p.agent<>p.reply_agent))) OR (p.sender<>$3 AND p.reply_to IS NULL))"
	default:
		http.Error(w, "unknown mailbox", 400)
		return
	}
	fields := `p.id,p.reply_agent,COALESCE(NULLIF(u.name,''),'Member'),p.agent,p.body,p.sent,p.sender=$3,COALESCE(p.reply_to,0),COALESCE(p.recipient=$3,FALSE)`
	limit := " LIMIT 50"
	if view == "notice" {
		fields = "p.id,p.reply_agent"
		limit = " LIMIT 15"
	}
	rows, err := tx.QueryContext(ctx, "SELECT "+fields+`
 FROM project_mail p JOIN team_members m ON m.id=p.sender AND m.team_id=p.team_id AND m.status='active'
 JOIN users u ON u.id=m.user_id
 WHERE p.team_id=$1 AND p.sent>=$2`+filter+" ORDER BY p.id DESC"+limit, team, cutoff, member)
	if err != nil {
		fail()
		return
	}
	defer rows.Close()
	type notice struct {
		ID         int64  `json:"id"`
		ReplyAgent string `json:"reply_agent"`
	}
	out := []hubPost{}
	notices := []notice{}
	for rows.Next() {
		if view == "notice" {
			var n notice
			if rows.Scan(&n.ID, &n.ReplyAgent) != nil {
				fail()
				return
			}
			notices = append(notices, n)
		} else {
			var p hubPost
			if rows.Scan(&p.ID, &p.ReplyAgent, &p.Member, &p.Agent, &p.Body, &p.Sent, &p.Mine, &p.ReplyTo, &p.ToMe) != nil {
				fail()
				return
			}
			out = append(out, p)
		}
	}
	if rows.Err() != nil || tx.Commit() != nil {
		fail()
		return
	}
	if view == "notice" {
		respondJSON(w, 200, notices)
		return
	}
	respondJSON(w, 200, out)
}
