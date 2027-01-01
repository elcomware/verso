package campaign

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/campaign"
	"github.com/elcomware/verso/internal/domain/project"
	publishing "github.com/elcomware/verso/internal/domain/publishing"
	db "github.com/elcomware/verso/internal/infrastructure/database/campaign"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	publishingdb "github.com/elcomware/verso/internal/infrastructure/database/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
)

func call(t *testing.T, m *http.ServeMux, method, path string, body any, want int) db.Record {
	t.Helper()
	data, _ := json.Marshal(body)
	r := httptest.NewRequest(method, path, bytes.NewReader(data))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	m.ServeHTTP(w, r)
	if w.Code != want || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("%s %s: %d %s", method, path, w.Code, w.Body.String())
	}
	var v db.Record
	if want < 300 && json.Unmarshal(w.Body.Bytes(), &v) != nil {
		t.Fatal(w.Body.String())
	}
	return v
}
func list(t *testing.T, m *http.ServeMux, path string, want int) db.Page {
	t.Helper()
	w := httptest.NewRecorder()
	m.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
	if w.Code != want || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatal(w.Code, w.Body.String())
	}
	var v db.Page
	if want == 200 && json.Unmarshal(w.Body.Bytes(), &v) != nil {
		t.Fatal(w.Body.String())
	}
	return v
}
func doc(id string, private bool) project.Project {
	text := "Local French note"
	return project.Project{ID: id, Name: "School", Schema: 2, Locale: "fr", Format: "square", Revision: 1, Updated: time.Now(), OwnerRestricted: private,
		Pages: []project.Page{{ID: "page", Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver", EN: project.Copy{Title: "Open day 12 February"}, FR: project.Copy{Title: "Journée du 12 février"}, CopyOverrides: project.CopyOverrides{"square": {"fr": {"title": {Value: &text}}}}}}}
}
func TestPersistedCampaignCorrectionAndIsolation(t *testing.T) {
	path := filepath.Join(t.TempDir(), "source.db")
	s, e := sqlite.Open(path)
	if e != nil {
		t.Fatal(e)
	}
	defer func() { s.DB.Close() }()
	if e = migrations.SQLitePublishing(s.DB); e != nil {
		t.Fatal(e)
	}
	p := doc("school", false)
	if e = p.Validate(); e != nil {
		t.Fatal(e)
	}
	if e = s.Put(t.Context(), p, 0); e != nil {
		t.Fatal(e)
	}
	hidden := doc("private", true)
	if e = s.Put(t.Context(), hidden, 0); e != nil {
		t.Fatal(e)
	}
	// Actual canonical manual queue review of a valid local image. The
	// fixture has no publisher or network grants; confirm records only local
	// synthetic manual evidence, not a real external post.
	var pixels bytes.Buffer
	if e = png.Encode(&pixels, image.NewRGBA(image.Rect(0, 0, 8, 8))); e != nil {
		t.Fatal(e)
	}
	oldImage := "data:image/png;base64," + base64.StdEncoding.EncodeToString(pixels.Bytes())
	now := time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC)
	queue := publishing.Queue{Store: publishingdb.New(s.DB), Now: func() time.Time { return now }}
	job := publishing.Snapshot{ID: "sent", Channel: "linkedin", Project: p.Name, Caption: "old caption", Alt: "old alt", Image: oldImage, Review: &publishing.ApprovalSource{ProjectID: p.ID, PageID: "page", Revision: 1, Audience: "limited"}}
	if _, e = queue.Schedule(t.Context(), job); e != nil {
		t.Fatal(e)
	}
	rows, e := queue.Store.List(t.Context())
	if e != nil || len(rows) != 1 || rows[0].Approval == nil {
		t.Fatal(rows, e)
	}
	proof := rows[0].Approval.Fingerprint
	if _, e = queue.Approve(t.Context(), "sent", proof, "Synthetic reviewer", true); e != nil {
		t.Fatal(e)
	}
	if e = queue.Store.ConfirmManual(t.Context(), "sent", now, ""); e != nil {
		t.Fatal(e)
	}
	var originalApproval string
	if e = s.DB.QueryRow("SELECT body FROM delivery_approvals WHERE delivery='sent'").Scan(&originalApproval); e != nil {
		t.Fatal(e)
	}

	m := http.NewServeMux()
	if e = Mount(m, s.DB, false); e != nil {
		t.Fatal(e)
	}
	source := campaign.Snapshot{ID: "campaign", Revision: 1, Facts: []campaign.Fact{{ID: "date", Kind: "date", Date: "2027-02-12"}}}
	en := db.Target{ID: "en", FactID: "date", ProjectID: "school", ProjectRevision: 1, PageID: "page", Field: "title", Locale: "en"}
	fr := en
	fr.ID = "fr"
	fr.Locale = "fr"
	frozen := en
	frozen.ID = "old"
	frozen.FrozenReleaseID = "sent"
	missing := en
	missing.ProjectID = "missing"
	private := en
	private.ProjectID = "private"
	stale := en
	stale.ProjectRevision = 2
	fakeFrozen := en
	fakeFrozen.FrozenReleaseID = "not-a-delivery"
	req := func(ts ...db.Target) any { return map[string]any{"source": source, "targets": ts} }
	for _, target := range []db.Target{missing, private, fakeFrozen} {
		call(t, m, "POST", "/api/campaigns", req(target), 404)
	}
	call(t, m, "POST", "/api/campaigns", req(stale), 409)
	call(t, m, "POST", "/api/campaigns", map[string]any{"source": source, "targets": []any{map[string]any{"id": "x", "override": false}}}, 400)
	v := call(t, m, "POST", "/api/campaigns", req(en, fr, frozen), 201)
	if len(v.Links) != 3 || !v.Links[1].Override || v.Links[0].Override || v.Links[0].Size.Width != 1080 || v.Links[2].FrozenReleaseID != "sent" {
		t.Fatal(v)
	}
	call(t, m, "POST", "/api/campaigns", req(en), 409)
	if v := list(t, m, "/api/campaigns/project/school", 200); len(v.Items) != 1 || v.Items[0].ID != "campaign" || v.Next != "" {
		t.Fatal(v)
	}
	list(t, m, "/api/campaigns/project/private", 404)
	list(t, m, "/api/campaigns/project/missing", 404)

	// Reopen the physical workspace and obtain the same source.
	s.DB.Close()
	s, e = sqlite.Open(path)
	if e != nil {
		t.Fatal(e)
	}
	m = http.NewServeMux()
	if e = Mount(m, s.DB, false); e != nil {
		t.Fatal(e)
	}
	v = call(t, m, "GET", "/api/campaigns/campaign", nil, 200)
	if v.Source.Revision != 1 {
		t.Fatal(v)
	}
	next := source
	next.Revision = 2
	next.Facts = []campaign.Fact{{ID: "date", Kind: "date", Date: "2027-02-19"}}
	v = call(t, m, "POST", "/api/campaigns/campaign/correct", next, 201)
	if len(v.Impacts) != 3 || v.Impacts[0].State != "review" || v.Impacts[1].State != "override" || v.Impacts[2].State != "frozen" {
		t.Fatal(v)
	}
	call(t, m, "POST", "/api/campaigns/campaign/correct", next, 409)
	var caption, image, status, approval string
	if e = s.DB.QueryRow("SELECT d.caption,d.image,d.status,a.body FROM deliveries d JOIN delivery_approvals a ON a.delivery=d.id WHERE d.id='sent'").Scan(&caption, &image, &status, &approval); e != nil || caption != "old caption" || image != oldImage || status != "confirmed" || approval != originalApproval {
		t.Fatal(caption, image, e)
	}
	got, e := s.Get(t.Context(), "school")
	if e != nil || got.Pages[0].EN.Title != p.Pages[0].EN.Title || *got.Pages[0].CopyOverrides["square"]["fr"]["title"].Value != "Local French note" || got.Revision != 1 {
		t.Fatal(got, e)
	}
	var count int
	if e = s.DB.QueryRow("SELECT count(*) FROM campaign_sources").Scan(&count); e != nil || count != 2 {
		t.Fatal(count, e)
	}
	if _, e = s.DB.Exec("UPDATE campaign_sources SET body='{}'"); e == nil {
		t.Fatal("historical source mutable")
	}
	other, e := sqlite.Open(filepath.Join(t.TempDir(), "foreign.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer other.DB.Close()
	foreign := http.NewServeMux()
	if e = Mount(foreign, other.DB, false); e != nil {
		t.Fatal(e)
	}
	call(t, foreign, "GET", "/api/campaigns/campaign", nil, 404)
	list(t, foreign, "/api/campaigns/project/school", 404)
	call(t, foreign, "POST", "/api/campaigns", req(en), 404)
	// A separately persisted campaign detects a changed actual project
	// revision before offering a review, without selecting the latest version.
	second := source
	second.ID = "stale_campaign"
	call(t, m, "POST", "/api/campaigns", map[string]any{"source": second, "targets": []db.Target{en}}, 201)
	p.Revision = 2
	if e = s.Put(t.Context(), p, 1); e != nil {
		t.Fatal(e)
	}
	corrected := next
	corrected.ID = second.ID
	v = call(t, m, "POST", "/api/campaigns/stale_campaign/correct", corrected, 201)
	if len(v.Impacts) != 1 || v.Impacts[0].State != "conflict" || v.Impacts[0].ExpectedProjectRevision != 1 {
		t.Fatal(v)
	}
	// Bounded real index and stable continuation across persisted revisions.
	en.ProjectRevision = 2
	for i := 0; i < 31; i++ {
		candidate := source
		candidate.ID = fmt.Sprintf("page_%02d", i)
		call(t, m, "POST", "/api/campaigns", map[string]any{"source": candidate, "targets": []db.Target{en}}, 201)
	}
	first := list(t, m, "/api/campaigns/project/school", 200)
	if len(first.Items) != 30 || first.Next != first.Items[29].ID {
		t.Fatal(first)
	}
	last := list(t, m, "/api/campaigns/project/school/after/"+first.Next, 200)
	if len(last.Items) != 3 || last.Next != "" || last.Items[0].ID <= first.Next {
		t.Fatal(last)
	}
	// A current private restriction closes reads to the old source too.
	p.OwnerRestricted = true
	p.Revision = 3
	if e = s.Put(t.Context(), p, 2); e != nil {
		t.Fatal(e)
	}
	call(t, m, "GET", "/api/campaigns/campaign", nil, 404)
}
