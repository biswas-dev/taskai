package api

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"time"
)

func TestProjectMail(t *testing.T) {
	s := NewTestServer(t)
	defer s.Close()
	a := s.CreateTestUser(t, "a@example.org", "testpass")
	b := s.CreateTestUser(t, "b@example.org", "testpass")
	x := createTestTeamForUser(t, s, a)
	y := createTestTeamForUser(t, s, a)
	call := func(user, project int64, view string, body any, status int) string {
		t.Helper()
		method := "GET"
		if body != nil {
			method = "POST"
		}
		w, r := makeAuthRequest(t, method, "/hub-mail?view="+view, body, user, map[string]string{"teamId": fmt.Sprint(project)})
		s.HandleProjectMail(w, r)
		if w.Code != status || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("got %d want %d %s", w.Code, status, w.Body)
		}
		return w.Body.String()
	}
	call(b, x, "notice", nil, 403)
	for _, id := range []int64{x, y} {
		addTeamMembership(t, s, id, b, "member", "active")
	}
	call(a, x, "", map[string]string{"body": "token: dummy"}, 422)
	call(a, x, "", map[string]string{"body": "Hello", "to_hub": "wrong"}, 422)
	call(a, x, "unknown", nil, 400)
	var first struct{ ID int64 }
	if err := json.Unmarshal([]byte(call(a, x, "", map[string]string{"body": "Check cache", "agent": "abcdef012345"}, 201)), &first); err != nil || first.ID <= 0 {
		t.Fatal(err)
	}
	if !strings.Contains(call(b, x, "inbox", nil, 200), "Check cache") || strings.Contains(call(b, y, "team", nil, 200), "Check cache") {
		t.Fatal("scope")
	}
	reply := map[string]any{"body": "Cache checked", "reply_to": first.ID, "agent": "012345abcdef"}
	call(b, y, "", reply, 404)
	call(a, x, "", map[string]any{"body": "Own agent reply", "reply_to": first.ID, "agent": "012345abcdef"}, 201)
	if n := call(a, x, "notice", nil, 200); !strings.Contains(n, "abcdef012345") {
		t.Fatal("missing reply to another agent on the same account", n)
	}
	call(b, x, "", reply, 201)
	if _, err := s.DB.Exec("UPDATE project_mail SET sent=1 WHERE id=$1", first.ID); err != nil {
		t.Fatal(err)
	}
	call(a, x, "", map[string]string{"body": "trigger cleanup"}, 201)
	var remaining int
	if err := s.DB.QueryRow("SELECT count(*) FROM project_mail WHERE id=$1", first.ID).Scan(&remaining); err != nil || remaining != 0 {
		t.Fatal("expired post remains", err)
	}
	if !strings.Contains(call(a, x, "inbox", nil, 200), "Cache checked") {
		t.Fatal("missing reply after cleanup")
	}
	call(b, x, "", reply, 404)
	if n := call(a, x, "notice", nil, 200); !strings.Contains(n, "abcdef012345") || strings.Contains(n, "body") || strings.Contains(n, "member") {
		t.Fatal(n)
	}
	if !strings.Contains(call(a, x, "inbox", nil, 200), `"to_me":true`) {
		t.Fatal("reply missing")
	}
	if _, err := s.DB.Exec("UPDATE team_members SET status='inactive' WHERE team_id=$1 AND user_id=$2", x, b); err != nil {
		t.Fatal(err)
	}
	call(b, x, "notice", nil, 403)
	call(b, x, "", reply, 403)
	if strings.Contains(call(a, x, "team", nil, 200), "Cache checked") {
		t.Fatal("inactive author")
	}
	for range 8 {
		call(a, x, "", map[string]string{"body": "test"}, 201)
	}
	call(a, x, "", map[string]string{"body": "test"}, 429)
}

func BenchmarkProjectMail(b *testing.B) {
	s := NewTestServer(b)
	defer s.Close()
	a := s.CreateTestUser(b, "a@example.org", "testpass")
	owner := s.CreateTestUser(b, "owner@example.org", "testpass")
	var team, sender int64
	if err := s.DB.QueryRow("INSERT INTO teams(name,owner_id) VALUES ('Example',$1) RETURNING id", owner).Scan(&team); err != nil {
		b.Fatal(err)
	}
	for _, user := range []int64{a, owner} {
		if err := s.DB.QueryRow("INSERT INTO team_members(team_id,user_id,role,status) VALUES ($1,$2,'member','active') RETURNING id", team, user).Scan(&sender); err != nil {
			b.Fatal(err)
		}
	}
	for range 1000 {
		if _, err := s.DB.Exec("INSERT INTO project_mail(team_id,sender,agent,body,sent) VALUES ($1,$2,'012345abcdef',$3,$4)", team, sender, strings.Repeat("x", 240), time.Now().Unix()); err != nil {
			b.Fatal(err)
		}
	}
	for _, view := range []string{"notice", "inbox"} {
		b.Run(view, func(b *testing.B) {
			b.ReportAllocs()
			for range b.N {
				w, r := makeAuthRequest(b, "GET", "/hub-mail?view="+view, nil, a, map[string]string{"teamId": fmt.Sprint(team)})
				s.HandleProjectMail(w, r)
				if w.Code != 200 || w.Body.Len() < 100 {
					b.Fatal(w.Code, w.Body.Len())
				}
				b.ReportMetric(float64(w.Body.Len()), "bytes/response")
			}
		})
	}
}
