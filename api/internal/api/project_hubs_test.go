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
	if _, err := s.DB.Exec("UPDATE project_hubs SET last_seen=last_seen-CASE WHEN alias='000000000002' THEN 2000 ELSE 1000 END WHERE alias IN ('000000000002','000000000003')"); err != nil {
		t.Fatal(err)
	}
	for _, alias := range []string{"000000000001", "abcdefabcdef"} {
		call(a, other, "0", "PUT", map[string]string{"name": "Test Mini", "alias": alias}, 204)
		var count, oldest, newer int
		err := s.DB.QueryRow(`SELECT count(*),sum(CASE WHEN alias='000000000002' THEN 1 ELSE 0 END),sum(CASE WHEN alias='000000000003' THEN 1 ELSE 0 END)
 FROM project_hubs h JOIN project_members m ON h.member_id=m.id WHERE m.project_id=$1`, other).Scan(&count, &oldest, &newer)
		if err != nil || count != 64 || newer != 1 || (oldest == 1) != (alias == "000000000001") {
			t.Fatal(count, oldest, newer, err)
		}
	}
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
	checkMine := func(visible bool) {
		w, r := makeAuthRequest(t, "GET", "/me/hubs", nil, b, nil)
		s.HandleMyHubs(w, r)
		if w.Code != 200 || strings.Contains(w.Body.String(), data["name"]) != visible {
			t.Fatal(w.Body.String())
		}
	}
	checkMine(true)
	if !strings.Contains(call(a, p, team, "GET", nil, 200), data["name"]) {
		t.Fatal("missing team Hub")
	}
	if _, err := s.DB.Exec("UPDATE team_members SET status='inactive' WHERE user_id=$1", b); err != nil {
		t.Fatal(err)
	}
	checkMine(false)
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

func TestMyHubs(t *testing.T) {
	s := NewTestServer(t)
	defer s.Close()
	a := s.CreateTestUser(t, "a@example.org", "testpass")
	b := s.CreateTestUser(t, "b@example.org", "testpass")
	p := s.CreateTestProject(t, a, "One")
	q := s.CreateTestProject(t, a, "Two")
	s.AddProjectMember(t, p, b, a, "member")
	register := func(user, project int64, name string) {
		w, r := makeAuthRequest(t, "PUT", "/hubs?team_id=0", map[string]string{"name": name, "alias": "123456789abc"}, user, map[string]string{"projectId": fmt.Sprint(project)})
		s.HandleProjectHubs(w, r)
		if w.Code != 204 {
			t.Fatal(w.Body.String())
		}
	}
	mine := func() string {
		w, r := makeAuthRequest(t, "GET", "/me/hubs", nil, a, nil)
		s.HandleMyHubs(w, r)
		if w.Code != 200 || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal(w.Code)
		}
		return w.Body.String()
	}
	register(a, p, "Desktop")
	if _, err := s.DB.Exec("UPDATE project_hubs SET last_seen=last_seen-600"); err != nil {
		t.Fatal(err)
	}
	register(a, q, "Laptop")
	register(b, p, "Other")
	if got := mine(); !strings.Contains(got, `"online":true`) || !strings.Contains(got, `"online":false`) || !strings.Contains(got, "Desktop") || !strings.Contains(got, "Laptop") || strings.Contains(got, "Other") || strings.Contains(got, "123456789abc") {
		t.Fatal(got)
	}
	if _, err := s.DB.Exec("DELETE FROM project_members WHERE user_id=$1 AND project_id=$2", a, q); err != nil {
		t.Fatal(err)
	}
	if got := mine(); strings.Contains(got, "Laptop") {
		t.Fatal(got)
	}
	if _, err := s.DB.Exec("UPDATE project_hubs SET last_seen=0"); err != nil {
		t.Fatal(err)
	}
	if got := strings.TrimSpace(mine()); got != "[]" {
		t.Fatal(got)
	}
}

func TestAccountHubsWithoutProjects(t *testing.T) {
	s := NewTestServer(t)
	defer s.Close()
	a := s.CreateTestUser(t, "a@example.org", "password")
	b := s.CreateTestUser(t, "b@example.org", "password")
	call := func(owner int64, method string, body any, status int) string {
		t.Helper()
		w, r := makeAuthRequest(t, method, "/me/hubs", body, owner, nil)
		s.HandleMyHubs(w, r)
		if w.Code != status {
			t.Fatalf("got %d instead of %d: %s", w.Code, status, w.Body.String())
		}
		return strings.TrimSpace(w.Body.String())
	}
	call(a, "PUT", map[string]string{"name": "Private", "alias": "bad"}, 400)
	for i := 0; i < 64; i++ {
		call(a, "PUT", map[string]string{"name": "Private", "alias": fmt.Sprintf("%012x", i)}, 204)
	}
	call(a, "PUT", map[string]string{"name": "Rename", "alias": "000000000001"}, 204)
	call(a, "PUT", map[string]string{"name": "Limit", "alias": "abcdef123456"}, 429)
	if got := call(a, "GET", nil, 200); strings.Count(got, `"project_id":0`) != 64 || !strings.Contains(got, "Rename") || strings.Contains(got, "alias") {
		t.Fatal(got)
	}
	if got := call(b, "GET", nil, 200); got != "[]" {
		t.Fatal(got)
	}
	if _, err := s.DB.Exec("UPDATE account_hubs SET last_seen=last_seen-301 WHERE alias='000000000001'"); err != nil {
		t.Fatal(err)
	}
	call(a, "PUT", map[string]string{"name": "New", "alias": "abcdef123456"}, 204)
	if got := call(a, "GET", nil, 200); strings.Contains(got, "Rename") || !strings.Contains(got, "New") {
		t.Fatal(got)
	}
	if _, err := s.DB.Exec("UPDATE account_hubs SET last_seen=0"); err != nil {
		t.Fatal(err)
	}
	if got := call(a, "GET", nil, 200); got != "[]" {
		t.Fatal(got)
	}
	call(a, "PUT", map[string]string{"name": "Private", "alias": "abcd12345678"}, 204)
	if _, err := s.DB.Exec("UPDATE account_hubs SET last_seen=last_seen-600"); err != nil {
		t.Fatal(err)
	}
	project := s.CreateTestProject(t, a, "Team")
	w, r := makeAuthRequest(t, "PUT", "/hubs?team_id=0", map[string]string{"name": "Work", "alias": "123456789abc"}, a, map[string]string{"projectId": fmt.Sprint(project)})
	s.HandleProjectHubs(w, r)
	if got := call(a, "GET", nil, 200); w.Code != 204 || !strings.Contains(got, "Work") || strings.Index(got, "Private") <= strings.Index(got, "Work") {
		t.Fatal(w.Code, got)
	}
}
