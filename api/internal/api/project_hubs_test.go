package api

import (
	"fmt"
	"strings"
	"testing"
)

func TestProjectHubDirectory(t *testing.T) {
	s := NewTestServer(t)
	defer s.Close()
	a := s.CreateTestUser(t, "a@example.com", "testpass")
	b := s.CreateTestUser(t, "b@example.com", "testpass")
	p := s.CreateTestProject(t, a, "one")
	other := s.CreateTestProject(t, a, "two")
	call := func(user, project int64, team, method string, body any, status int) string {
		t.Helper()
		w, r := makeAuthRequest(t, method, "/hubs?team_id="+team, body, user, map[string]string{"projectId": fmt.Sprint(project)})
		s.HandleProjectHubs(w, r)
		if w.Code != status {
			t.Fatalf("%s got %d expected %d: %s", method, w.Code, status, w.Body.String())
		}
		return w.Body.String()
	}
	data := map[string]string{"name": "Test Mini", "alias": "012345678abc"}
	call(b, p, "0", "PUT", data, 403)
	call(b, p, "0", "GET", nil, 403)
	s.AddProjectMember(t, p, b, a, "member")
	call(a, p, "3", "GET", nil, 403)
	call(a, p, "0", "PUT", map[string]string{"name": "Test Mini", "alias": "host.local"}, 400)
	call(b, p, "0", "PUT", map[string]string{"name": "invalid\nname", "alias": data["alias"]}, 400)
	call(b, p, "0", "PUT", data, 204)
	call(b, p, "0", "PUT", data, 204)
	if got := call(a, p, "0", "GET", nil, 200); strings.Count(got, data["name"]) != 1 || strings.Contains(got, data["alias"]) || strings.Contains(got, "@") {
		t.Fatal(got)
	}
	if strings.TrimSpace(call(a, other, "0", "GET", nil, 200)) != "[]" {
		t.Fatal("cross-project leak")
	}
	for i := 0; i < 64; i++ {
		call(a, other, "0", "PUT", map[string]string{"name": "Test Mini", "alias": fmt.Sprintf("%012x", i)}, 204)
	}
	call(a, other, "0", "PUT", data, 429)
	call(a, other, "0", "PUT", map[string]string{"name": "Test Mini", "alias": "000000000001"}, 204)
	if _, err := s.DB.Exec("UPDATE project_hubs SET last_seen=0"); err != nil {
		t.Fatal(err)
	}
	if strings.TrimSpace(call(a, p, "0", "GET", nil, 200)) != "[]" {
		t.Fatal("expired")
	}
	call(b, p, "0", "PUT", data, 204)
	var teamID int64
	if err := s.DB.QueryRow("INSERT INTO teams(name,owner_id) VALUES ('Team',$1) RETURNING id", a).Scan(&teamID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB.Exec("UPDATE projects SET team_id=$1,shared_with_team=TRUE WHERE id=$2", teamID, p); err != nil {
		t.Fatal(err)
	}
	team := fmt.Sprint(teamID)
	call(b, p, team, "GET", nil, 403)
	addTeamMembership(t, s, teamID, a, "owner", "active")
	addTeamMembership(t, s, teamID, b, "member", "active")
	call(a, p, "0", "GET", nil, 403)
	if strings.TrimSpace(call(a, p, team, "GET", nil, 200)) != "[]" {
		t.Fatal("private entries visible to team")
	}
	call(b, p, team, "PUT", data, 204)
	if !strings.Contains(call(a, p, team, "GET", nil, 200), data["name"]) {
		t.Fatal("missing team Hub")
	}
	if _, err := s.DB.Exec("UPDATE team_members SET status='inactive' WHERE user_id=$1", b); err != nil {
		t.Fatal(err)
	}
	call(b, p, team, "PUT", data, 403)
	call(b, p, team, "GET", nil, 403)
	if strings.TrimSpace(call(a, p, team, "GET", nil, 200)) != "[]" {
		t.Fatal("inactive Hub")
	}
	if _, err := s.DB.Exec("DELETE FROM project_members WHERE user_id=$1 AND project_id=$2", b, p); err != nil {
		t.Fatal(err)
	}
	call(b, p, team, "GET", nil, 403)
	if strings.TrimSpace(call(a, p, team, "GET", nil, 200)) != "[]" {
		t.Fatal("revoked member")
	}
}
