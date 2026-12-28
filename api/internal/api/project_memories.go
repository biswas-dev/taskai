package api

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
)

type projectCopy struct {
	ID        int64  `json:"id"`
	Title     string `json:"title"`
	Body      string `json:"body"`
	Author    string `json:"author"`
	CanRemove bool   `json:"can_remove"`
	Mine      bool   `json:"mine"`
	Sent      int64  `json:"sent"`
}

// Each parent project uses its team as the access boundary. A subproject invite gives no access.
const memoryAudience = `WITH allowed AS (
 SELECT user_id,role FROM team_members WHERE team_id=$1 AND status='active'
), me AS (SELECT user_id,role FROM allowed WHERE user_id=$2) `

func (s *Server) HandleProjectMemories(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	uid, ok := GetUserID(r)
	if !ok {
		respondError(w, 401, "authentication required", "unauthorized")
		return
	}
	pid, err := strconv.ParseInt(chi.URLParam(r, "teamId"), 10, 64)
	invalid := func() { respondError(w, 400, "Check the project and memory.", "invalid_input") }
	failure := func() { respondError(w, 500, "Project memory unavailable.", "internal_error") }
	denied := func() { respondError(w, 403, "Active project membership required.", "forbidden") }
	if err != nil || pid <= 0 {
		invalid()
		return
	}
	ctx := r.Context()
	if r.Method == http.MethodDelete {
		id, err := strconv.ParseInt(chi.URLParam(r, "memoryId"), 10, 64)
		if err != nil || id <= 0 {
			invalid()
			return
		}
		result, err := s.db.ExecContext(ctx, memoryAudience+`UPDATE project_memories SET title='',body='',expires=-1 WHERE project_id=$1 AND expires>=0 AND id=$3 AND EXISTS (SELECT 1 FROM me WHERE me.user_id=project_memories.author_id OR me.role='owner')`, pid, uid, id)
		if err != nil {
			failure()
			return
		}
		if n, e := result.RowsAffected(); e != nil {
			failure()
			return
		} else if n == 0 {
			respondError(w, 404, "Shared memory unavailable.", "not_found")
			return
		}
		w.WriteHeader(204)
		return
	}
	if r.Method == http.MethodPost {
		var input struct {
			Origin  string `json:"origin"`
			Expires int64  `json:"expires"`
			Title   string `json:"title"`
			Body    string `json:"body"`
		}
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 65536))
		dec.DisallowUnknownFields()
		if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF || strings.ContainsRune(input.Title+input.Body+input.Origin, 0) || len(input.Origin) > 128 || input.Expires < 0 || strings.TrimSpace(input.Title) == "" || len(input.Title) > 512 || strings.TrimSpace(input.Body) == "" || len(input.Body) > 16384 {
			invalid()
			return
		}
		encoded, _ := json.Marshal(input)
		if input.Origin != "" {
			encoded = []byte("hub:" + input.Origin)
		}
		digest := fmt.Sprintf("%x", sha256.Sum256(encoded))
		now := time.Now().Unix()
		// Keep the digest after withdrawal so delayed retries cannot restore a copy.
		conflict := "digest=excluded.digest"
		if input.Expires > 0 && input.Expires <= now {
			input.Title, input.Body, input.Expires = "", "", -1
			conflict = "title='',body='',expires=-1"
		}
		tx, err := s.db.BeginTx(ctx, nil)
		if err != nil {
			failure()
			return
		}
		defer tx.Rollback()
		if _, err := tx.ExecContext(ctx, memoryAudience+`UPDATE project_memories SET title='',body='',expires=-1 WHERE project_id=$1 AND expires>0 AND expires<=$3 AND EXISTS (SELECT 1 FROM me)`, pid, uid, now); err != nil {
			failure()
			return
		}
		if input.Origin == "" {
			if _, err := tx.ExecContext(ctx, memoryAudience+`DELETE FROM project_memories WHERE project_id=$1 AND author_id IN (SELECT user_id FROM me) AND digest=$3 AND expires=-1`, pid, uid, digest); err != nil {
				failure()
				return
			}
		}
		result, err := tx.ExecContext(ctx, memoryAudience+`INSERT INTO project_memories(project_id,author_id,title,body,sent,digest,expires)
 SELECT $1,me.user_id,$3,$4,$5,$6,$7 FROM me WHERE TRUE
 ON CONFLICT(project_id,author_id,digest) DO UPDATE SET `+conflict, pid, uid, input.Title, input.Body, now, digest, input.Expires)
		if err != nil {
			failure()
			return
		}
		if n, err := result.RowsAffected(); err != nil {
			failure()
			return
		} else if n != 1 {
			denied()
			return
		}
		if tx.Commit() != nil {
			failure()
			return
		}
		w.WriteHeader(204)
		return
	}
	var out struct {
		Members  int           `json:"members"`
		Memories []projectCopy `json:"memories"`
	}
	out.Memories = []projectCopy{}
	err = s.db.QueryRowContext(ctx, memoryAudience+`SELECT count(*) FROM allowed CROSS JOIN me`, pid, uid).Scan(&out.Members)
	if err != nil {
		failure()
		return
	}
	if out.Members == 0 {
		denied()
		return
	}
	before := int64(1<<63 - 1)
	if raw := r.URL.Query().Get("before"); raw != "" {
		before, err = strconv.ParseInt(raw, 10, 64)
		if err != nil || before < 1 {
			invalid()
			return
		}
	}
	rows, err := s.db.QueryContext(ctx, memoryAudience+`SELECT x.id,x.title,x.body,COALESCE(NULLIF(a.name,''),'Member'),a.id=me.user_id,(a.id=me.user_id OR me.role='owner'),x.sent
 FROM project_memories x JOIN users a ON x.author_id=a.id CROSS JOIN me
 WHERE x.project_id=$1 AND x.id<$3 AND (x.expires=0 OR x.expires>$4)
 ORDER BY x.id DESC LIMIT 25`, pid, uid, before, time.Now().Unix())
	if err != nil {
		failure()
		return
	}
	defer rows.Close()
	for rows.Next() {
		var item projectCopy
		if rows.Scan(&item.ID, &item.Title, &item.Body, &item.Author, &item.Mine, &item.CanRemove, &item.Sent) != nil {
			failure()
			return
		}
		out.Memories = append(out.Memories, item)
	}
	if rows.Err() != nil {
		failure()
		return
	}
	respondJSON(w, 200, out)
}
