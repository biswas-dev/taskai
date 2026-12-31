package api

import (
	"net/http"
	"testing"
)

func TestCreateWikiAnnotation_FindsTheQuote(t *testing.T) {
	ts := NewTestServer(t)
	defer ts.Close()
	f := newWikiVisibilityFixture(t, ts)
	content := "# Audit 🙂\n\n[draw:abc:edit:m]\n\nKept in `audit_outbox` & **safe**.\n\n| A | B |\n|---|---|\n| one | twice |\n\nIt's here twice. A banana."
	if err := ts.DB.Client.WikiPage.UpdateOneID(f.openPage).SetContent(content).Exec(t.Context()); err != nil {
		t.Fatal(err)
	}

	tests := []struct {
		name, quote, wantText string
		wantStatus            int
	}{
		{"visible text", "Kept in audit_outbox & safe.", "Kept in audit_outbox & safe.", http.StatusCreated},
		{"markdown source", "Kept in `audit_outbox` & **safe**.", "Kept in audit_outbox & safe.", http.StatusCreated},
		{"table cell", "one", "one", http.StatusCreated},
		{"on the page twice", "twice", "", http.StatusBadRequest},
		{"overlaps itself", "ana", "", http.StatusBadRequest},
		{"not on the page", "missing", "", http.StatusBadRequest},
		{"no visible text", " ", "", http.StatusBadRequest},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec, req := ts.MakeAuthRequest(t, http.MethodPost, "/", map[string]any{"selected_text": tt.quote}, f.carol, pageParam(f.openPage))
			ts.HandleCreateWikiAnnotation(rec, req)
			AssertStatusCode(t, rec.Code, tt.wantStatus)
			if tt.wantStatus != http.StatusCreated {
				return
			}
			var got WikiAnnotation
			DecodeJSON(t, rec, &got)
			if got.SelectedText != tt.wantText || got.EndOffset-got.StartOffset != len(tt.wantText) {
				t.Errorf("got %q at %d-%d", got.SelectedText, got.StartOffset, got.EndOffset)
			}
		})
	}

	// The emoji is two UTF-16 units in the browser.
	start, end, _, err := locateWikiQuote("🙂 ok", "ok")
	if err != nil || start != 3 || end != 5 {
		t.Errorf("got %d-%d, %v, want 3-5", start, end, err)
	}
}
