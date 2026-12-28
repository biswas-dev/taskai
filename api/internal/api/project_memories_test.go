package api

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

func TestProjectMemoryIsolation(t *testing.T) {
	s := NewTestServer(t)
	defer s.Close()
	a := s.CreateTestUser(t, "a@example.org", "password")
	b := s.CreateTestUser(t, "b@example.org", "password")
	c := s.CreateTestUser(t, "c@example.org", "password")
	makeProject := func(name string) int64 {
		var id int64
		if err := s.DB.QueryRow("INSERT INTO teams(name,owner_id) VALUES ($1,$2) RETURNING id", name, a).Scan(&id); err != nil {
			t.Fatal(err)
		}
		addTeamMembership(t, s, id, a, "owner", "active")
		addTeamMembership(t, s, id, b, "member", "active")
		return id
	}
	p, q := makeProject("First"), makeProject("Second")
	child := s.CreateTestProject(t, a, "Engineering")
	if _, err := s.DB.Exec("UPDATE projects SET team_id=$1 WHERE id=$2", p, child); err != nil {
		t.Fatal(err)
	}
	s.AddProjectMember(t, child, c, a, "member")
	call := func(user, project int64, body any, status int) string {
		t.Helper()
		method := "GET"
		if body != nil {
			method = "POST"
		}
		w, r := makeAuthRequest(t, method, "/hub-memories", body, user, map[string]string{"teamId": fmt.Sprint(project)})
		s.HandleProjectMemories(w, r)
		if w.Code != status || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%d %s", w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	copy := map[string]string{"title": "First copy", "body": "Shared text"}
	call(a, p, map[string]string{"title": "Invalid", "body": "bad\x00text"}, 400)
	call(c, p, map[string]any{"title": "Expired", "body": "Expired", "origin": "sample", "expires": 1}, 403)
	call(c, p, nil, 403)
	call(a, p, map[string]string{"title": "One", "body": "Two", "source": "private"}, 400)
	call(a, p, map[string]any{"title": "Once", "body": "Text", "origin": "sample", "expires": 4102444800}, 204)
	call(a, p, map[string]any{"title": "Retry", "body": "Retry", "origin": "sample"}, 204)
	if !strings.Contains(call(b, p, nil, 200), "Once") {
		t.Fatal("missing shared copy")
	}
	call(a, p, map[string]any{"title": "Expired", "body": "Expired", "origin": "sample", "expires": 1}, 204)
	call(a, p, map[string]any{"title": "Once", "body": "Text", "origin": "sample", "expires": 4102444800}, 204)
	if strings.Contains(call(b, p, nil, 200), "Once") {
		t.Fatal("stale shared copy")
	}
	call(a, p, copy, 204)
	call(a, p, copy, 204)
	if got := call(a, p, nil, 200); strings.Count(got, "First copy") != 1 {
		t.Fatal(got)
	}
	call(b, q, map[string]string{"title": "Second copy", "body": "Other"}, 204)
	if got := call(b, p, nil, 200); !strings.Contains(got, "First copy") || strings.Contains(got, "Second copy") {
		t.Fatal(got)
	}
	if got := call(a, q, nil, 200); !strings.Contains(got, "Second copy") || strings.Contains(got, "First copy") {
		t.Fatal(got)
	}
	addTeamMembership(t, s, p, c, "member", "active")
	if got := call(c, p, nil, 200); !strings.Contains(got, "Shared text") {
		t.Fatal(got)
	}
	if _, err := s.DB.Exec("UPDATE team_members SET status='inactive' WHERE user_id=$1", c); err != nil {
		t.Fatal(err)
	}
	call(c, p, nil, 403)
	call(c, p, copy, 403)
	if _, err := s.DB.Exec("DELETE FROM team_members WHERE user_id=$1 AND team_id=$2", b, p); err != nil {
		t.Fatal(err)
	}
	call(b, p, nil, 403)
	call(b, p, copy, 403)
	call(b, q, nil, 200)
	for i := 0; i < 25; i++ {
		call(a, q, map[string]string{"title": fmt.Sprint(i), "body": "extra"}, 204)
	}
	var page struct {
		Memories []projectCopy `json:"memories"`
	}
	if err := json.Unmarshal([]byte(call(a, q, nil, 200)), &page); err != nil || len(page.Memories) != 25 {
		t.Fatal(err, len(page.Memories))
	}
	for _, before := range []int64{0, page.Memories[24].ID} {
		w, r := makeAuthRequest(t, "GET", fmt.Sprintf("/hub-memories?before=%d", before), nil, a, map[string]string{"teamId": fmt.Sprint(q)})
		s.HandleProjectMemories(w, r)
		if before == 0 && w.Code != 400 || before > 0 && (w.Code != 200 || !strings.Contains(w.Body.String(), "Second copy")) {
			t.Fatal(w.Code, w.Body.String())
		}
	}
	call(b, q, map[string]string{"title": "Former member", "body": "Test"}, 204)
	var ownerPage struct {
		Memories []projectCopy `json:"memories"`
	}
	if err := json.Unmarshal([]byte(call(a, q, nil, 200)), &ownerPage); err != nil || !ownerPage.Memories[0].CanRemove || ownerPage.Memories[0].Mine {
		t.Fatal("missing owner access")
	}
	if _, err := s.DB.Exec("UPDATE team_members SET status='inactive' WHERE user_id=$1 AND team_id=$2", b, q); err != nil {
		t.Fatal(err)
	}
	w, r := makeAuthRequest(t, "DELETE", "/hub-memories", nil, a, map[string]string{"teamId": fmt.Sprint(q), "memoryId": fmt.Sprint(ownerPage.Memories[0].ID)})
	s.HandleProjectMemories(w, r)
	if w.Code != 204 {
		t.Fatal(w.Code)
	}
	if _, err := s.DB.Exec("UPDATE team_members SET status='active' WHERE user_id=$1 AND team_id=$2", b, q); err != nil {
		t.Fatal(err)
	}
	for _, user := range []int64{b, a} {
		w, r := makeAuthRequest(t, "DELETE", "/hub-memories", nil, user, map[string]string{"teamId": fmt.Sprint(q), "memoryId": fmt.Sprint(page.Memories[0].ID)})
		s.HandleProjectMemories(w, r)
		want := 404
		if user == a {
			want = 204
		}
		if w.Code != want || strings.Contains(call(b, q, nil, 200), "Second copy") != (user == a) {
			t.Fatal(w.Code)
		}
	}
	call(a, q, map[string]string{"title": "24", "body": "extra"}, 204)
	if !strings.Contains(call(b, q, nil, 200), `"title":"24"`) {
		t.Fatal("explicit share failed after removal")
	}
}
