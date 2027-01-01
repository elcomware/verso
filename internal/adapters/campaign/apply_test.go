package campaign

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/application"
	core "github.com/elcomware/verso/internal/domain/campaign"
	"github.com/elcomware/verso/internal/domain/draftset"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/domain/project"
	publishing "github.com/elcomware/verso/internal/domain/publishing"
	db "github.com/elcomware/verso/internal/infrastructure/database/campaign"
	sets "github.com/elcomware/verso/internal/infrastructure/database/draftset"
	"github.com/elcomware/verso/internal/infrastructure/database/editorial"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	publishingdb "github.com/elcomware/verso/internal/infrastructure/database/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
)

func applyRequest(t *testing.T, m *http.ServeMux, body map[string]any, status int) []byte {
	t.Helper()
	return applyAt(t, m, "controlled", body, status)
}
func applyAt(t *testing.T, m *http.ServeMux, id string, body map[string]any, status int) []byte {
	t.Helper()
	data, _ := json.Marshal(body)
	r := httptest.NewRequest("POST", "/api/campaigns/"+id+"/apply", bytes.NewReader(data))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	m.ServeHTTP(w, r)
	if w.Code != status {
		t.Fatalf("apply status=%d expected=%d: %s", w.Code, status, w.Body.String())
	}
	return w.Body.Bytes()
}

func undoAt(t *testing.T, m *http.ServeMux, id string, body map[string]any, status int) []byte {
	t.Helper()
	data, _ := json.Marshal(body)
	r := httptest.NewRequest("POST", "/api/campaigns/"+id+"/undo-application", bytes.NewReader(data))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	m.ServeHTTP(w, r)
	if w.Code != status {
		t.Fatalf("undo status=%d wanted=%d %s", w.Code, status, w.Body.String())
	}
	return w.Body.Bytes()
}

func TestExplicitPageApply(t *testing.T) {
	s, e := sqlite.Open(filepath.Join(t.TempDir(), "source.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer s.DB.Close()
	p := doc("school", false)
	p.Pages[0].EN.Title = "2027-04-10"
	p.Pages[0].CopyOverrides = nil
	p.Pages[0].Layers = []project.Layer{{ID: "headline", Kind: "text", Field: "title"}}
	if e = s.Put(t.Context(), p, 0); e != nil {
		t.Fatal(e)
	}
	mux := http.NewServeMux()
	if e = MountScopedWithApply(mux, s.DB, true, false, true, func(context.Context) plans.Rules {
		return plans.Rules{"agent": 1, "wizard": 1, "create.poster": 1, "pages": 20}
	}); e != nil {
		t.Fatal(e)
	}
	source := core.Snapshot{ID: "controlled", Revision: 1, Facts: []core.Fact{{ID: "date", Kind: "date", Date: "2027-04-10"}}}
	target := db.Target{ID: "link", FactID: "date", ProjectID: p.ID, ProjectRevision: 1, PageID: "page", Field: "title", Locale: "en"}
	call(t, mux, "POST", "/api/campaigns", map[string]any{"source": source, "targets": []db.Target{target}}, 201)
	source.Revision = 2
	source.Facts[0].Date = "2027-04-17"
	call(t, mux, "POST", "/api/campaigns/controlled/correct", source, 201)
	req := map[string]any{"requestId": "one", "linkId": "link", "sourceRevision": 2, "projectRevision": 1}
	checkActions(t, mux, "controlled", "apply", float64(2), float64(1))
	var sourceBefore, nativeBefore []byte
	if e = s.DB.QueryRow("SELECT body FROM campaign_sources WHERE id='controlled' AND revision=2").Scan(&sourceBefore); e != nil {
		t.Fatal(e)
	}
	if e = s.DB.QueryRow("SELECT document FROM projects WHERE id='school'").Scan(&nativeBefore); e != nil {
		t.Fatal(e)
	}
	receipt := applyRequest(t, mux, req, 201)
	var sourceAfter, historical []byte
	if e = s.DB.QueryRow("SELECT body FROM campaign_sources WHERE id='controlled' AND revision=2").Scan(&sourceAfter); e != nil || !bytes.Equal(sourceBefore, sourceAfter) {
		t.Fatal("source revision mutated", e)
	}
	if e = s.DB.QueryRow("SELECT document FROM project_history WHERE id='school' AND revision=1").Scan(&historical); e != nil || !bytes.Equal(nativeBefore, historical) {
		t.Fatal("native previous revision lost", e)
	}
	if _, e = s.DB.Exec("UPDATE campaign_applications SET body='bad' WHERE request_id='one'"); e == nil {
		t.Fatal("mutable receipt")
	}
	if _, e = s.DB.Exec("DELETE FROM campaign_applications WHERE request_id='one'"); e == nil {
		t.Fatal("deletable receipt")
	}
	checkActions(t, mux, "controlled", "undo", float64(2), float64(2))
	projection := call(t, mux, "GET", "/api/campaigns/controlled", nil, 200)
	if len(projection.Applications) != 1 || projection.Applications[0].NewRevision != 2 || projection.Links[0].SourceRevision != 2 || projection.Fields[0].Revision != 2 {
		t.Fatal(projection)
	}

	saved, e := s.Get(t.Context(), p.ID)
	if e != nil {
		t.Fatal(e)
	}
	expected := p
	expected.Revision = 2
	expected.Updated = saved.Updated
	expected.Pages[0].EN.Title = "2027-04-17"
	if !reflect.DeepEqual(saved, expected) {
		t.Fatalf("unexpected native changes: %+v", saved)
	}
	if again := applyRequest(t, mux, req, 201); !bytes.Equal(again, receipt) {
		t.Fatal("retry receipt changed")
	}
	req["projectRevision"] = 2
	applyRequest(t, mux, req, 409)
	req["requestId"] = "other"
	req["projectRevision"] = 1
	applyRequest(t, mux, req, 409)
	source.Revision = 3
	source.Facts[0].Date = "2027-04-24"
	corrected := call(t, mux, "POST", "/api/campaigns/controlled/correct", source, 201)
	if len(corrected.Impacts) != 1 || corrected.Impacts[0].State != "review" || corrected.Impacts[0].ExpectedProjectRevision != 2 || corrected.Impacts[0].Before != "2027-04-17" {
		t.Fatal(corrected)
	}
	undoAt(t, mux, "controlled", map[string]any{"requestId": "late-undo", "applicationId": "one", "sourceRevision": 2, "projectRevision": 2}, 409)
	req = map[string]any{"requestId": "two", "linkId": "link", "sourceRevision": 3, "projectRevision": 2}
	applyRequest(t, mux, req, 201)
	saved, e = s.Get(t.Context(), p.ID)
	if e != nil || saved.Revision != 3 || saved.Pages[0].EN.Title != "2027-04-24" {
		t.Fatal(saved, e)
	}
}

func permitted(context.Context) plans.Rules {
	return plans.Rules{"agent": 1, "wizard": 1, "create.poster": 1, "pages": 20}
}
func TestPageApplyRejectsAndRollsBack(t *testing.T) {
	for _, name := range []string{"locked", "hidden", "rich", "override", "other-size-override", "unbound", "approved-term", "not-entire-field", "stale-native", "invalid-source-revision", "wrong-link", "arbitrary-value", "plan", "private", "delivery", "album", "receipt-failure"} {
		t.Run(name, func(t *testing.T) {
			s, e := sqlite.Open(filepath.Join(t.TempDir(), "native.db"))
			if e != nil {
				t.Fatal(e)
			}
			defer s.DB.Close()
			p := doc("school", name == "private")
			p.Pages[0].EN.Title = "2027-04-10"
			p.Pages[0].CopyOverrides = nil
			p.Pages[0].Layers = []project.Layer{{ID: "headline", Kind: "text", Field: "title"}}
			layer := &p.Pages[0].Layers[0]
			switch name {
			case "locked":
				layer.Locked = true
			case "hidden":
				layer.Hidden = true
			case "rich":
				layer.Runs = map[string][]project.Span{"en": {{From: 0, To: 4, Emphasis: project.Emphasis{Ink: "#112233"}}}}
			case "override", "other-size-override":
				format := "square"
				if name == "other-size-override" {
					format = "wide"
				}
				date := "2027-04-10"
				p.Pages[0].CopyOverrides = project.CopyOverrides{format: {"en": {"title": {Value: &date}}}}
			case "unbound":
				layer.Field = ""
				layer.EN = "Independent"
			case "approved-term":
				p.ApprovedCopy = project.ApprovedCopy{{Kind: "cta", Value: "2027-04-10"}}
			case "not-entire-field":
				p.Pages[0].EN.Title = "Open day: 2027-04-10"
			}
			if e = p.Validate(); e != nil {
				t.Fatal("invalid native fixture", e)
			}
			if e = s.Put(t.Context(), p, 0); e != nil {
				t.Fatal(e)
			}
			if e = migrations.SQLitePublishing(s.DB); e != nil {
				t.Fatal(e)
			}
			tx, e := s.DB.BeginTx(t.Context(), nil)
			if e != nil {
				t.Fatal(e)
			}
			if e = migrations.SQLiteManualAlbumArtifacts(t.Context(), tx); e != nil {
				t.Fatal(e)
			}
			if e = tx.Commit(); e != nil {
				t.Fatal(e)
			}
			mux := http.NewServeMux()
			if e = MountScopedWithApply(mux, s.DB, true, false, true, permitted); e != nil {
				t.Fatal(e)
			}
			src := core.Snapshot{ID: "controlled", Revision: 1, Facts: []core.Fact{{ID: "date", Kind: "date", Date: "2027-04-10"}}}
			target := db.Target{ID: "link", FactID: "date", ProjectID: p.ID, ProjectRevision: 1, PageID: "page", Field: "title", Locale: "en"}
			call(t, mux, "POST", "/api/campaigns", map[string]any{"source": src, "targets": []db.Target{target}}, 201)
			src.Revision = 2
			src.Facts[0].Date = "2027-04-17"
			call(t, mux, "POST", "/api/campaigns/controlled/correct", src, 201)
			req := map[string]any{"requestId": "one", "linkId": "link", "sourceRevision": 2, "projectRevision": 1}
			status := 409
			switch name {
			case "stale-native":
				p.Revision = 2
				p.Pages[0].EN.Title = "Manual edit"
				if e = s.Put(t.Context(), p, 1); e != nil {
					t.Fatal(e)
				}
			case "invalid-source-revision":
				req["sourceRevision"] = 3
			case "wrong-link":
				req["linkId"] = "wrong"
				status = 404
			case "arbitrary-value":
				req["after"] = "Unapproved replacement"
				status = 400
			case "private":
				mux = http.NewServeMux()
				if e = MountScopedWithApply(mux, s.DB, false, false, true, permitted); e != nil {
					t.Fatal(e)
				}
				status = 404
			case "plan":
				mux = http.NewServeMux()
				if e = MountScopedWithApply(mux, s.DB, true, false, true, func(context.Context) plans.Rules {
					return plans.Rules{"wizard": 1, "agent": 1, "create.poster": 0, "pages": 20}
				}); e != nil {
					t.Fatal(e)
				}
				status = 403
			case "delivery":
				var pixels bytes.Buffer
				if e = png.Encode(&pixels, image.NewRGBA(image.Rect(0, 0, 8, 8))); e != nil {
					t.Fatal(e)
				}
				now := time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC)
				queue := publishing.Queue{Store: publishingdb.New(s.DB), Now: func() time.Time { return now }}
				job := publishing.Snapshot{ID: "frozen", Channel: "linkedin", Project: p.Name, Caption: "old caption", Alt: "old alt", Image: "data:image/png;base64," + base64.StdEncoding.EncodeToString(pixels.Bytes()), Review: &publishing.ApprovalSource{ProjectID: p.ID, PageID: "page", Revision: 1, Audience: "limited"}}
				if _, e = queue.Schedule(t.Context(), job); e != nil {
					t.Fatal(e)
				}
				rows, e := queue.Store.List(t.Context())
				if e != nil || len(rows) != 1 || rows[0].Approval == nil {
					t.Fatal(rows, e)
				}
				if _, e = queue.Approve(t.Context(), "frozen", rows[0].Approval.Fingerprint, "Synthetic reviewer", true); e != nil {
					t.Fatal(e)
				}
			case "album":
				// The canonical album migration is real; simulate a sealed immutable local
				// row to prove the veto on identity independently of media rendering.
				if _, e = s.DB.Exec("INSERT INTO manual_album_artifacts(proof,project_id,revision,manifest,sealed) VALUES(?,?,1,?,1)", string(bytes.Repeat([]byte("a"), 64)), p.ID, []byte("{}")); e != nil {
					t.Fatal(e)
				}
			case "receipt-failure":
				if _, e = s.DB.Exec("CREATE TRIGGER injected_receipt_failure BEFORE INSERT ON campaign_applications BEGIN SELECT RAISE(ABORT,'injected'); END"); e != nil {
					t.Fatal(e)
				}
				status = 500
			}
			snapshot := func(query string) []byte {
				t.Helper()
				var data []byte
				if e := s.DB.QueryRow(query).Scan(&data); e != nil && e != sql.ErrNoRows {
					t.Fatal(e)
				}
				return data
			}
			original := snapshot("SELECT document FROM projects WHERE id='school'")
			source := snapshot("SELECT body FROM campaign_sources WHERE id='controlled' AND revision=2")
			approval := snapshot("SELECT body FROM delivery_approvals WHERE delivery='frozen'")
			var history int
			if e = s.DB.QueryRow("SELECT count(*) FROM project_history").Scan(&history); e != nil {
				t.Fatal(e)
			}
			switch name {
			case "locked", "hidden", "rich", "override", "other-size-override", "unbound", "approved-term", "not-entire-field", "stale-native", "plan", "delivery", "album":
				w := httptest.NewRecorder()
				mux.ServeHTTP(w, httptest.NewRequest("GET", "/api/campaigns/controlled", nil))
				var record map[string]any
				if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &record) != nil {
					t.Fatal(w.Code, w.Body.String())
				}
				if record["actions"] != nil {
					t.Fatal("unsafe host eligibility", record["actions"])
				}
			}
			applyRequest(t, mux, req, status)
			if !bytes.Equal(original, snapshot("SELECT document FROM projects WHERE id='school'")) || !bytes.Equal(source, snapshot("SELECT body FROM campaign_sources WHERE id='controlled' AND revision=2")) || !bytes.Equal(approval, snapshot("SELECT body FROM delivery_approvals WHERE delivery='frozen'")) {
				t.Fatal("refused apply changed native, source or frozen bytes")
			}
			var receipts, afterHistory int
			if e = s.DB.QueryRow("SELECT count(*) FROM campaign_applications").Scan(&receipts); e != nil || receipts != 0 {
				t.Fatal(receipts, e)
			}
			if e = s.DB.QueryRow("SELECT count(*) FROM project_history").Scan(&afterHistory); e != nil || afterHistory != history {
				t.Fatal(afterHistory, history, e)
			}
		})
	}
}

func TestApplyGeneratedNativeOneLinkAndHistoryRecovery(t *testing.T) {
	raw, e := os.ReadFile("../../domain/draftset/testdata/agent-v1-en.json")
	if e != nil {
		t.Fatal(e)
	}
	var request draftset.Request
	if e = json.Unmarshal(raw, &request); e != nil {
		t.Fatal(e)
	}
	s, e := sqlite.Open(filepath.Join(t.TempDir(), "native.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer s.DB.Close()
	ed, e := editorial.Open(s.DB)
	if e != nil {
		t.Fatal(e)
	}
	rules := func(context.Context) plans.Rules { return plans.Default().Matrix[plans.Ultimate] }
	store, e := sets.Open(s.DB, time.Now, rules, true, true)
	if e != nil {
		t.Fatal(e)
	}
	receipt, e := store.Commit(t.Context(), request, true)
	if e != nil {
		t.Fatal(e)
	}
	post, e := s.Get(t.Context(), request.Outputs[0].ID)
	if e != nil {
		t.Fatal(e)
	}
	carousel, e := s.Get(t.Context(), request.Outputs[1].ID)
	if e != nil {
		t.Fatal(e)
	}
	article, e := ed.Load(t.Context(), request.Outputs[5].ID)
	if e != nil {
		t.Fatal(e)
	}
	oldTitle := post.Pages[0].EN.Title
	if oldTitle != carousel.Pages[0].EN.Title {
		t.Fatal("fixture titles differ")
	}
	mux := http.NewServeMux()
	if e = MountScopedWithApply(mux, s.DB, false, true, true, rules); e != nil {
		t.Fatal(e)
	}
	source := core.Snapshot{ID: request.Source.ID, Revision: 1, Facts: []core.Fact{{ID: "headline", Kind: "message", EN: oldTitle, FR: "Titre initial synthétique"}}}
	links := []db.Target{
		{ID: "post", FactID: "headline", ProjectID: post.ID, ProjectRevision: post.Revision, PageID: post.Pages[0].ID, Scope: "page", Field: "title", Locale: "en"},
		{ID: "carousel", FactID: "headline", ProjectID: carousel.ID, ProjectRevision: carousel.Revision, PageID: carousel.Pages[0].ID, Scope: "page", Field: "title", Locale: "en"},
		{ID: "article", FactID: "headline", ProjectID: article.ID, ProjectRevision: article.Revision, BlockID: article.Blocks[0].ID, Scope: "block", Field: "text", Locale: article.Locale},
	}
	record := call(t, mux, "POST", "/api/campaigns", map[string]any{"source": source, "targets": links, "originDraftSetId": request.ID}, 201)
	if record.Origin == nil || record.Origin.DraftSetID != receipt.ID || record.Origin.SourceID != receipt.SourceID {
		t.Fatal(record.Origin)
	}
	source.Revision = 2
	source.Facts[0].EN = "A corrected admissions checklist"
	source.Facts[0].FR = "Titre corrigé synthétique"
	call(t, mux, "POST", "/api/campaigns/"+source.ID+"/correct", source, 201)
	input := map[string]any{"requestId": "generated-apply", "linkId": "post", "sourceRevision": 2, "projectRevision": 1}
	applied := applyAt(t, mux, source.ID, input, 201)
	// Actual independent native outputs and reviewed receipt stay identical.
	other, e := s.Get(t.Context(), carousel.ID)
	if e != nil || !reflect.DeepEqual(carousel, other) {
		t.Fatal("carousel changed", e)
	}
	a, e := ed.Load(t.Context(), article.ID)
	if e != nil || !reflect.DeepEqual(article, a) {
		t.Fatal("editorial changed", e)
	}
	saved, e := s.Get(t.Context(), post.ID)
	if e != nil || saved.Revision != 2 || saved.Pages[0].EN.Title != source.Facts[0].EN || saved.Pages[0].FR.Title != post.Pages[0].FR.Title {
		t.Fatal("incorrect native result", e)
	}
	before, e := store.Get(t.Context(), request.ID)
	if e != nil || !reflect.DeepEqual(receipt, before) {
		t.Fatal("immutable reviewed set receipt changed", e)
	}
	applyAt(t, mux, source.ID, map[string]any{"requestId": "article-denied", "linkId": "article", "sourceRevision": 2, "projectRevision": 1}, 409)
	// Native history recovery is an explicit separate ordinary save with
	// current CAS. No automatic undo or provider action is exposed.
	native := application.ProjectService{Repo: s, Now: time.Now}
	version, e := native.Version(t.Context(), post.ID, 1)
	if e != nil || !reflect.DeepEqual(version, post) {
		t.Fatal("native prior revision missing", e)
	}
	version.Revision = saved.Revision
	result, e := native.Save(t.Context(), version)
	if e != nil || result.Revision != 3 {
		t.Fatal(result, e)
	}
	restored, e := native.Load(t.Context(), post.ID)
	if e != nil || restored.Pages[0].EN.Title != oldTitle {
		t.Fatal("native history recovery failed", e)
	}
	undoAt(t, mux, source.ID, map[string]any{"requestId": "stale-undo", "applicationId": "generated-apply", "sourceRevision": 2, "projectRevision": 2}, 409)
	if later := applyAt(t, mux, source.ID, input, 201); !bytes.Equal(later, applied) {
		t.Fatal("historical retry rewrites current native project")
	}
	if _, e = native.Save(t.Context(), version); e != project.ErrConflict {
		t.Fatal("stale restore accepted", e)
	}
	source.Revision = 3
	source.Facts[0].EN = "A second correction"
	source.Facts[0].FR = "Deuxième correction"
	next := call(t, mux, "POST", "/api/campaigns/"+source.ID+"/correct", source, 201)
	for _, impact := range next.Impacts {
		if impact.LinkID == "post" && impact.State != "conflict" {
			t.Fatal("manual recovery was not surfaced as conflict", impact)
		}
	}
	applyAt(t, mux, source.ID, map[string]any{"requestId": "after-restore", "linkId": "post", "sourceRevision": 3, "projectRevision": 3}, 409)
}

func TestExplicitReceiptUndo(t *testing.T) {
	s, e := sqlite.Open(filepath.Join(t.TempDir(), "source.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer s.DB.Close()
	p := doc("school", false)
	p.Pages[0].EN.Title = "2027-04-10"
	p.Pages[0].CopyOverrides = nil
	if e = s.Put(t.Context(), p, 0); e != nil {
		t.Fatal(e)
	}
	mux := http.NewServeMux()
	if e = MountScopedWithApply(mux, s.DB, true, false, true, permitted); e != nil {
		t.Fatal(e)
	}
	source := core.Snapshot{ID: "controlled", Revision: 1, Facts: []core.Fact{{ID: "date", Kind: "date", Date: "2027-04-10"}}}
	target := db.Target{ID: "link", FactID: "date", ProjectID: p.ID, ProjectRevision: 1, PageID: "page", Field: "title", Locale: "en"}
	call(t, mux, "POST", "/api/campaigns", map[string]any{"source": source, "targets": []db.Target{target}}, 201)
	source.Revision = 2
	source.Facts[0].Date = "2027-04-17"
	call(t, mux, "POST", "/api/campaigns/controlled/correct", source, 201)
	applied := map[string]any{"requestId": "one", "linkId": "link", "sourceRevision": 2, "projectRevision": 1}
	originalReceipt := applyRequest(t, mux, applied, 201)
	undo := func(body map[string]any, status int) []byte {
		t.Helper()
		data, _ := json.Marshal(body)
		r := httptest.NewRequest("POST", "/api/campaigns/controlled/undo-application", bytes.NewReader(data))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("undo status=%d wanted=%d %s", w.Code, status, w.Body.String())
		}
		return w.Body.Bytes()
	}
	input := map[string]any{"requestId": "undo-one", "applicationId": "one", "sourceRevision": 2, "projectRevision": 2}
	denied := http.NewServeMux()
	if e = MountScopedWithApply(denied, s.DB, true, false, true, func(context.Context) plans.Rules { return nil }); e != nil {
		t.Fatal(e)
	}
	undoAt(t, denied, "controlled", input, 403)
	tx, e := s.DB.BeginTx(t.Context(), nil)
	if e != nil {
		t.Fatal(e)
	}
	if e = migrations.SQLiteManualAlbumArtifacts(t.Context(), tx); e != nil {
		t.Fatal(e)
	}
	if e = tx.Commit(); e != nil {
		t.Fatal(e)
	}
	if _, e = s.DB.Exec("INSERT INTO manual_album_artifacts(proof,project_id,revision,manifest,sealed) VALUES(?,?,2,?,1)", string(bytes.Repeat([]byte("b"), 64)), p.ID, []byte("{}")); e != nil {
		t.Fatal(e)
	}
	undo(input, 409)
	// Remove this synthetic fixture, never a product undo of an immutable album.
	if _, e = s.DB.Exec("DELETE FROM manual_album_artifacts WHERE project_id=?", p.ID); e != nil {
		t.Fatal(e)
	}

	// Inject failure after native CAS; transaction must roll back and remain retryable.
	if _, e = s.DB.Exec("CREATE TRIGGER injected_undo_failure BEFORE INSERT ON campaign_application_undos BEGIN SELECT RAISE(ABORT,'injected'); END"); e != nil {
		// Until endpoint/schema exists, still exercise the actual missing route (RED).
		undo(input, 201)
		t.Fatal(e)
	}
	undo(input, 500)
	saved, e := s.Get(t.Context(), p.ID)
	if e != nil || saved.Revision != 2 || saved.Pages[0].EN.Title != "2027-04-17" {
		t.Fatal("failed undo mutated current", e)
	}
	if _, e = s.DB.Exec("DROP TRIGGER injected_undo_failure"); e != nil {
		t.Fatal(e)
	}
	input["projectRevision"] = 1
	undo(input, 409)
	input["projectRevision"] = 2
	// Two simultaneous equivalent retries must serialize through the native
	// transaction and receive the same committed inverse exactly once.
	type response struct {
		status int
		body   []byte
	}
	responses := make(chan response, 2)
	raw, _ := json.Marshal(input)
	for range 2 {
		go func() {
			r := httptest.NewRequest("POST", "/api/campaigns/controlled/undo-application", bytes.NewReader(raw))
			r.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, r)
			responses <- response{w.Code, w.Body.Bytes()}
		}()
	}
	first, second := <-responses, <-responses
	if first.status != 201 || second.status != 201 || !bytes.Equal(first.body, second.body) {
		t.Fatal("inverse concurrent retry", first, second)
	}
	result := first.body
	restored, e := s.Get(t.Context(), p.ID)
	if e != nil || restored.Revision != 3 || restored.Pages[0].EN.Title != "2027-04-10" {
		t.Fatal("undo did not restore only field", e)
	}
	expected := p
	expected.Revision = 3
	expected.Updated = restored.Updated
	if !reflect.DeepEqual(restored, expected) {
		t.Fatal("undo changed other native fields")
	}
	if again := undo(input, 201); !bytes.Equal(again, result) {
		t.Fatal("inverse retry changed receipt")
	}
	if again := applyRequest(t, mux, applied, 201); !bytes.Equal(again, originalReceipt) {
		t.Fatal("forward historical receipt changed")
	}
	input["projectRevision"] = 3
	undo(input, 409)
	input["projectRevision"] = 2
	input["requestId"] = "undo-two"
	undo(input, 409)
	if _, e = s.DB.Exec("UPDATE campaign_application_undos SET body='bad'"); e == nil {
		t.Fatal("inverse mutable")
	}
	if _, e = s.DB.Exec("DELETE FROM campaign_application_undos"); e == nil {
		t.Fatal("inverse deletable")
	}
}

func checkActions(t *testing.T, m *http.ServeMux, id, kind string, source, revision float64) {
	t.Helper()
	w := httptest.NewRecorder()
	m.ServeHTTP(w, httptest.NewRequest("GET", "/api/campaigns/"+id, nil))
	var record map[string]any
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &record) != nil {
		t.Fatal(w.Code, w.Body.String())
	}
	entries, ok := record["actions"].([]any)
	if !ok || len(entries) != 1 {
		t.Fatalf("missing exact server-advertised %s action: %+v", kind, record["actions"])
	}
	action, ok := entries[0].(map[string]any)
	if !ok || action["linkId"] != "link" {
		t.Fatal(action)
	}
	offered, ok := action[kind].(map[string]any)
	if !ok || offered["sourceRevision"] != source || offered["projectRevision"] != revision {
		t.Fatal(action)
	}
}
