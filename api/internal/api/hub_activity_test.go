package api

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

func TestHubActivity(t *testing.T) {
	s := NewTestServer(t)
	defer s.Close()
	a := s.CreateTestUser(t, "a@example.com", "testpass")
	b := s.CreateTestUser(t, "b@example.com", "testpass")
	p := s.CreateTestProject(t, a, "one")
	other := s.CreateTestProject(t, a, "two")
	team := createTestTeamForUser(t, s, a)
	if _, err := s.DB.Exec("UPDATE projects SET shared_with_team=TRUE,team_id=$1", team); err != nil {
		t.Fatal(err)
	}
	view := "team"
	call := func(user, project int64, body any, want int) string {
		t.Helper()
		method := "GET"
		if body != nil {
			method = "POST"
		}
		w, r := makeAuthRequest(t, method, fmt.Sprintf("/hub-activity?team_id=%d&view=%s", team, view), body, user, map[string]string{"projectId": fmt.Sprint(project)})
		s.HandleHubActivity(w, r)
		if w.Code != want || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("got %d want %d: %s", w.Code, want, w.Body.String())
		}
		return w.Body.String()
	}
	read := func(user int64) []hubPost {
		var rows []hubPost
		if json.Unmarshal([]byte(call(user, p, nil, 200)), &rows) != nil {
			t.Fatal("invalid activity")
		}
		return rows
	}
	data := map[string]any{"agent": "012345678abc", "body": "Review cache"}
	call(b, p, nil, 403)
	s.AddProjectMember(t, p, b, a, "viewer")
	call(b, p, nil, 403)
	addTeamMembership(t, s, team, b, "member", "active")
	call(b, p, data, 403)
	call(b, other, nil, 403)
	if _, err := s.DB.Exec("UPDATE project_members SET role='member' WHERE user_id=$1", b); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"", "user@example.com", "secret=sample", "https://example.com", "a\nb", strings.Repeat("a", 401)} {
		call(a, p, map[string]any{"agent": "012345678abc", "body": bad}, 422)
	}
	data["member"] = "someone"
	call(a, p, data, 422)
	delete(data, "member")
	data["to_hub"] = "Mini"
	call(a, p, data, 409)
	if _, err := s.DB.Exec("INSERT INTO project_hubs(member_id,audience,hub_name,alias,last_seen) SELECT id,$1,'Mini','ffeeddccbbaa',9999999999 FROM project_members WHERE user_id=$2 AND project_id=$3", team, b, p); err != nil {
		t.Fatal(err)
	}
	call(a, p, data, 201)
	delete(data, "to_hub")
	first := read(b)
	if len(first) != 1 || first[0].Mine || !first[0].ToMe || first[0].ToHub != "Mini" || first[0].Body != "Review cache" {
		t.Fatal(first)
	}
	data["reply_to"] = first[0].ID
	data["agent"] = "abcdef012345"
	data["body"] = "Fixed cache"
	call(a, other, data, 404)
	call(b, p, data, 201)
	got := read(a)
	if len(got) != 2 || !got[0].ToMe || got[0].ReplyAgent != first[0].Agent || got[0].Mine || !got[1].Mine {
		t.Fatal(got)
	}
	view = "mine"
	if posts := read(a); len(posts) != 1 || !posts[0].Mine {
		t.Fatal(posts)
	}
	view = "inbox"
	if posts := read(a); len(posts) != 1 || !posts[0].ToMe {
		t.Fatal(posts)
	}
	view = "team"
	if _, err := s.DB.Exec("UPDATE team_members SET status='inactive' WHERE user_id=$1", b); err != nil {
		t.Fatal(err)
	}
	call(b, p, nil, 403)
	call(b, p, data, 403)
	if len(read(a)) != 1 {
		t.Fatal("inactive sender")
	}
	if _, err := s.DB.Exec("UPDATE hub_activity SET sent=0"); err != nil {
		t.Fatal(err)
	}
	if len(read(a)) != 0 {
		t.Fatal("expired")
	}
	call(a, p, data, 404)
	delete(data, "reply_to")
	call(a, p, map[string]string{"body": strings.Repeat("é", 401)}, 422)
	call(a, p, map[string]string{"body": strings.Repeat("é", 400)}, 201)
	for i := 1; i < 10; i++ {
		call(a, p, data, 201)
	}
	call(a, p, data, 429)
	if _, err := s.DB.Exec("UPDATE projects SET shared_with_team=FALSE"); err != nil {
		t.Fatal(err)
	}
	call(a, p, nil, 403)
}
