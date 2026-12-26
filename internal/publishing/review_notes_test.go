package publishing

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

func TestReviewNotesFrozenOutput(t *testing.T) {
	q, db, job, _ := reviewFixture(t, false)
	ctx := t.Context()
	const campaign = `{"pages":[{"id":"poster","duration":4.1},{"id":"clip","duration":5}]}`
	if _, err := db.Exec("UPDATE projects SET document=? WHERE id='source'", campaign); err != nil {
		t.Fatal(err)
	}
	if _, err := q.Schedule(ctx, job); err != nil {
		t.Fatal(err)
	}
	source := reviewedItem(t, q, core.Awaiting).Approval
	mux := http.NewServeMux()
	register(mux, q)
	path := "/api/deliveries/job/comments"
	input := map[string]any{"id": "first", "fingerprint": source.Fingerprint, "pageId": "poster", "atMs": 0, "locale": "en", "text": "Hold"}
	api(t, mux, "POST", path, input, 200)
	api(t, mux, "POST", path, input, 200)
	input["text"] = "changed"
	api(t, mux, "POST", path, input, 409)
	input["id"] = "second"
	input["atMs"] = 4100
	api(t, mux, "POST", path, input, 400)
	input["pageId"] = "clip"
	input["locale"] = "fr"
	input["text"] = "Vérifier"
	api(t, mux, "POST", path, input, 200)
	input["id"] = "third"
	for _, bad := range []any{nil, -1, 9100, 0.5} {
		input["atMs"] = bad
		api(t, mux, "POST", path, input, 400)
	}
	input["atMs"] = 8000
	api(t, mux, "POST", path, input, 200)
	var doc string
	if err := db.QueryRow("SELECT document FROM projects WHERE id='source' AND revision=7").Scan(&doc); err != nil || doc != campaign {
		t.Fatal("comment modified the project", err)
	}
	other := job
	other.ID = "other"
	other.Channel = "linkedin"
	if _, err := q.Schedule(ctx, other); err != nil {
		t.Fatal(err)
	}
	api(t, mux, "POST", "/api/deliveries/other/comments", input, 409)
	if _, err := q.Approve(ctx, job.ID, source.Fingerprint, "Lou", true); err != nil {
		t.Fatal(err)
	}
	input["id"] = "late"
	api(t, mux, "POST", path, input, 409)
	if _, err := db.Exec("UPDATE projects SET revision=8 WHERE id='source'"); err != nil {
		t.Fatal(err)
	}
	var history core.ReviewThread
	if err := json.Unmarshal([]byte(api(t, mux, "GET", path, nil, 200)), &history); err != nil {
		t.Fatal(err)
	}
	if len(history.Notes) != 3 || history.Notes[2].OffsetMs != 3900 || history.Notes[1].PageNumber != 2 || history.Status != core.Held || history.Fingerprint != source.Fingerprint || history.Revision != 7 {
		t.Fatalf("wrong review history %+v", history)
	}
}

func TestReviewNotesStorageBounds(t *testing.T) {
	q, db, j, _ := reviewFixture(t, false)
	ctx := t.Context()
	if _, err := db.Exec(`UPDATE projects SET document='{"pages":[{"id":"poster","duration":5}]}' WHERE id='source'`); err != nil {
		t.Fatal(err)
	}
	if _, err := q.Schedule(ctx, j); err != nil {
		t.Fatal(err)
	}
	a := reviewedItem(t, q, core.Awaiting).Approval
	start := 0
	n := core.NoteInput{ID: "n", PageID: "poster", AtMs: &start, Fingerprint: a.Fingerprint, Text: strings.Repeat("👋", 300) + "!", Locale: "en"}
	if _, err := q.Comment(ctx, j.ID, n); !errors.Is(err, core.ErrApproval) {
		t.Fatal("text exceeds the editor's 600 UTF-16 code units", err)
	}
	n.Text = strings.Repeat("👋", 300)
	if _, err := q.Comment(ctx, j.ID, n); err != nil {
		t.Fatal(err)
	}
	for i := 1; i < 100; i++ {
		n.ID = fmt.Sprintf("note%d", i)
		if err := q.Store.AddNote(ctx, j.ID, n, q.Now()); err != nil {
			t.Fatal(i, err)
		}
	}
	if _, err := q.Comment(ctx, j.ID, n); err != nil {
		t.Fatal("retry at capacity", err)
	}
	n.ID = "over"
	if _, err := q.Comment(ctx, j.ID, n); !errors.Is(err, core.ErrConflict) {
		t.Fatal("exceeded note quota", err)
	}
	history, err := q.Store.Thread(ctx, j.ID)
	if err != nil || len(history.Notes) != 100 {
		t.Fatal("review history changed", err)
	}
}

func TestReviewPageStartIsOnlyAvailableForCurrentPendingJob(t *testing.T) {
	q, db, job, _ := reviewFixture(t, false)
	ctx := t.Context()
	const doc = `{"pages":[{"id":"private","duration":4.1,"caption":"hidden"},{"id":"poster","duration":6}]}`
	if _, err := db.Exec("UPDATE projects SET document=? WHERE id='source'", doc); err != nil {
		t.Fatal(err)
	}
	if _, err := q.Schedule(ctx, job); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	register(mux, q)
	const path = "/api/deliveries/job/comments"
	raw := api(t, mux, "GET", path, nil, 200)
	var thread core.ReviewThread
	if err := json.Unmarshal([]byte(raw), &thread); err != nil || thread.StartMs == nil || *thread.StartMs != 4100 || strings.Contains(raw, "private") || strings.Contains(raw, "hidden") {
		t.Fatal("wrong reviewer page anchor", err)
	}
	input := map[string]any{"id": "first", "fingerprint": thread.Fingerprint, "pageId": "poster", "atMs": *thread.StartMs, "locale": "fr", "text": "Vérifier"}
	api(t, mux, "POST", path, input, 200)
	if _, err := db.Exec("UPDATE projects SET revision=8 WHERE id='source'"); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(api(t, mux, "GET", path, nil, 200), "startMs") {
		t.Fatal("stale review still permits notes")
	}
}
