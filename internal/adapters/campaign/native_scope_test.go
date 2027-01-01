package campaign

import (
	"bytes"
	"context"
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

	"github.com/elcomware/verso/internal/domain/articles"
	"github.com/elcomware/verso/internal/domain/campaign"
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
	editorialport "github.com/elcomware/verso/internal/ports/editorial"
)

func TestControlledNativeLayerAndDocumentBlocks(t *testing.T) {
	raw, e := os.ReadFile("../../domain/draftset/testdata/agent-v1-en.json")
	if e != nil {
		t.Fatal(e)
	}
	var req draftset.Request
	if e = json.Unmarshal(raw, &req); e != nil {
		t.Fatal(e)
	}
	path := filepath.Join(t.TempDir(), "local.db")
	s, e := sqlite.Open(path)
	if e != nil {
		t.Fatal(e)
	}
	defer func() { s.DB.Close() }()
	ed, e := editorial.Open(s.DB)
	if e != nil {
		t.Fatal(e)
	}
	store, e := sets.Open(s.DB, time.Now, func(context.Context) plans.Rules { return plans.Default().Matrix[plans.Ultimate] }, true, true)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = store.Commit(t.Context(), req, true); e != nil {
		t.Fatal(e)
	}
	info, e := s.Get(t.Context(), req.Outputs[2].ID)
	if e != nil {
		t.Fatal(e)
	}
	diagram, e := s.Get(t.Context(), req.Outputs[3].ID)
	if e != nil {
		t.Fatal(e)
	}
	article, e := ed.Load(t.Context(), req.Outputs[5].ID)
	if e != nil {
		t.Fatal(e)
	}
	book, e := ed.Load(t.Context(), req.Outputs[6].ID)
	if e != nil {
		t.Fatal(e)
	}
	m := http.NewServeMux()
	if e = MountScoped(m, s.DB, false, true, true); e != nil {
		t.Fatal(e)
	}
	source := campaign.Snapshot{ID: req.Source.ID, Revision: 1, Facts: []campaign.Fact{{ID: "date", Kind: "date", Date: "2027-02-12"}}}
	layer := db.Target{ID: "info", FactID: "date", ProjectID: info.ID, ProjectRevision: 1, Scope: "layer", PageID: info.Pages[0].ID, LayerID: "step-1", Field: "text", Locale: "en"}
	another := layer
	another.ID = "diagram"
	another.ProjectID = diagram.ID
	another.PageID = diagram.Pages[0].ID
	another.LayerID = "note-1"
	block := db.Target{ID: "article", FactID: "date", ProjectID: article.ID, ProjectRevision: 1, Scope: "block", BlockID: article.Blocks[0].ID, Field: "text", Locale: article.Locale}
	chapter := block
	chapter.ID = "book"
	chapter.ProjectID = book.ID
	chapter.BlockID = book.Blocks[1].ID
	input := func(ts ...db.Target) any {
		return map[string]any{"source": source, "targets": ts, "originDraftSetId": req.ID}
	}
	bad := layer
	bad.LayerID = "headline"
	call(t, m, "POST", "/api/campaigns", input(bad), 404) // bound copy, not independent
	bad = layer
	bad.LayerID = "missing"
	call(t, m, "POST", "/api/campaigns", input(bad), 404)
	bad = layer
	bad.Locale = "fr"
	call(t, m, "POST", "/api/campaigns", input(bad), 404) // un-authored translation
	bad = layer
	bad.BlockID = block.BlockID
	call(t, m, "POST", "/api/campaigns", input(bad), 400)
	bad = block
	bad.PageID = info.Pages[0].ID
	call(t, m, "POST", "/api/campaigns", input(bad), 400)
	bad = block
	bad.Locale = "fr"
	call(t, m, "POST", "/api/campaigns", input(bad), 400)
	bad = block
	bad.FrozenReleaseID = "not-approved"
	call(t, m, "POST", "/api/campaigns", input(bad), 400)
	bad = block
	bad.ProjectRevision = 2
	call(t, m, "POST", "/api/campaigns", input(bad), 409)
	bad = chapter
	bad.BlockID = book.Blocks[2].ID
	call(t, m, "POST", "/api/campaigns", input(bad), 404) // actual page break
	// A native output must reopen the exact existing reviewed source.
	var origin db.OriginLookup
	openOrigin := func(path string) db.OriginLookup {
		t.Helper()
		origin = db.OriginLookup{}
		w := httptest.NewRecorder()
		m.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &origin) != nil {
			t.Fatal(w.Code, w.Body.String())
		}
		return origin
	}
	pending := openOrigin("/api/campaigns/project/" + info.ID + "/origin")
	if pending.Origin.DraftSetID != req.ID || pending.Origin.SourceID != req.Source.ID || pending.CampaignID != "" {
		t.Fatal(pending)
	}
	random := source
	random.ID = "not-canonical"
	call(t, m, "POST", "/api/campaigns", map[string]any{"source": random, "targets": []db.Target{layer}}, 409)
	call(t, m, "POST", "/api/campaigns", map[string]any{"source": random, "targets": []db.Target{layer}, "originDraftSetId": req.ID}, 409)
	// An old pre-origin graph on this native output is not silently
	// remapped or duplicated. Use a transaction-isolated historical
	// fixture, then roll it back before the normal creation.
	legacy := map[string]any{"source": random, "links": []map[string]any{{"id": "old", "projectId": info.ID, "scope": "layer"}}}
	legacyBody, _ := json.Marshal(legacy)
	if _, e = s.DB.Exec("INSERT INTO campaign_sources(id,revision,body) VALUES(?,?,?)", random.ID, 1, legacyBody); e != nil {
		t.Fatal(e)
	}
	call(t, m, "POST", "/api/campaigns", input(layer), 409)
	call(t, m, "GET", "/api/campaigns/project/"+info.ID+"/origin", nil, 409)
	// Remove synthetic test fixture only, no product delete capability.
	if _, e = s.DB.Exec("DROP TRIGGER immutable_campaign_source_delete; DELETE FROM campaign_sources WHERE id=?", random.ID); e != nil {
		t.Fatal(e)
	}
	// Restore the repository's immutability mechanism by reopening mount.
	m = http.NewServeMux()
	if e = MountScoped(m, s.DB, false, true, true); e != nil {
		t.Fatal(e)
	}
	v := call(t, m, "POST", "/api/campaigns", input(layer, another, block, chapter), 201)
	if v.Origin == nil || *v.Origin != pending.Origin {
		t.Fatal(v.Origin)
	}
	// The generated article and other visual output discover the same graph.
	fromDocument := openOrigin("/api/campaigns/document/" + article.ID + "/origin")
	fromDiagram := openOrigin("/api/campaigns/project/" + diagram.ID + "/origin")
	if fromDocument.CampaignID != source.ID || fromDiagram.CampaignID != source.ID || fromDocument.ControlledOrigin == nil || *fromDocument.ControlledOrigin != pending.Origin {
		t.Fatal(fromDocument, fromDiagram)
	}
	call(t, m, "POST", "/api/campaigns", input(layer), 409)
	// Reopen the actual workspace. The immutable origin is not session
	// state. A newer reviewed set of the same source discovers the same
	// controlled graph, without implicitly attaching its new output.
	s.DB.Close()
	s, e = sqlite.Open(path)
	if e != nil {
		t.Fatal(e)
	}
	ed, e = editorial.Open(s.DB)
	if e != nil {
		t.Fatal(e)
	}
	store, e = sets.Open(s.DB, time.Now, func(context.Context) plans.Rules { return plans.Default().Matrix[plans.Ultimate] }, true, true)
	if e != nil {
		t.Fatal(e)
	}
	m = http.NewServeMux()
	if e = MountScoped(m, s.DB, false, true, true); e != nil {
		t.Fatal(e)
	}
	reopened := openOrigin("/api/campaigns/document/" + book.ID + "/origin")
	if reopened.CampaignID != source.ID || reopened.ControlledOrigin == nil || *reopened.ControlledOrigin != pending.Origin {
		t.Fatal(reopened)
	}
	nextSet := req
	nextSet.ID = "next-reviewed-set"
	nextSet.Source.Revision = 2
	nextSet.Source.RequestedKinds = []string{"post"}
	nextSet.Source.Variants = []draftset.Variant{req.Source.Variants[0]}
	out := req.Outputs[0]
	fresh := *out.Project
	fresh.ID = "next-reviewed-post"
	out.ID = fresh.ID
	out.Project = &fresh
	nextSet.Outputs = []draftset.Output{out}
	if _, e = store.Commit(t.Context(), nextSet, false); e != nil {
		t.Fatal(e)
	}
	newerOrigin := openOrigin("/api/campaigns/project/" + fresh.ID + "/origin")
	if newerOrigin.Origin.SourceRevision != 2 || newerOrigin.Origin.DraftSetID != nextSet.ID || newerOrigin.CampaignID != source.ID || newerOrigin.ControlledOrigin == nil || newerOrigin.ControlledOrigin.SourceRevision != 1 {
		t.Fatal(newerOrigin)
	}
	sameGraph := call(t, m, "GET", "/api/campaigns/"+source.ID, nil, 200)
	if len(sameGraph.Links) != 4 || sameGraph.Origin == nil || *sameGraph.Origin != pending.Origin {
		t.Fatal(sameGraph)
	}
	unattached := db.Target{ID: "fresh", FactID: "date", ProjectID: fresh.ID, ProjectRevision: 1, PageID: fresh.Pages[0].ID, Field: "title", Locale: fresh.Locale}
	call(t, m, "POST", "/api/campaigns", map[string]any{"source": source, "targets": []db.Target{unattached}, "originDraftSetId": nextSet.ID}, 409)

	if len(v.Fields) != 4 || v.Links[0].Scope != "layer" || v.Links[0].ParentPageID != info.Pages[0].ID || v.Links[0].UnitID != "step-1" || v.Links[2].Scope != "block" || v.Links[2].UnitID != article.Blocks[0].ID || v.Links[2].Size != nil {
		t.Fatal(v)
	}
	expected := []string{req.Source.Variants[2].Copy.Sections[0].Title, req.Source.Variants[3].Copy.Sections[0].Body, article.Blocks[0].Text, book.Blocks[1].Text}
	for i, f := range v.Fields {
		if f.Value == nil || *f.Value != expected[i] || f.State != "current" || f.Locked || f.Override || f.FrozenVerified {
			t.Fatal(f)
		}
	}
	// Native field bodies do not enter the immutable campaign store.
	var stored []byte
	if e = s.DB.QueryRow("SELECT body FROM campaign_sources WHERE id=?", source.ID).Scan(&stored); e != nil || bytes.Contains(stored, []byte(`"fields"`)) {
		t.Fatal("stored projection", e)
	}
	var listed db.Page
	w := httptest.NewRecorder()
	m.ServeHTTP(w, httptest.NewRequest("GET", "/api/campaigns/document/"+article.ID, nil))
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &listed) != nil || len(listed.Items) != 1 || listed.Items[0].ID != source.ID {
		t.Fatal(w.Code, w.Body.String())
	}
	call(t, m, "GET", "/api/campaigns/project/"+article.ID, nil, 404)
	omitted := http.NewServeMux()
	if e = Mount(omitted, s.DB, false); e != nil {
		t.Fatal(e)
	}
	call(t, omitted, "GET", "/api/campaigns/"+source.ID, nil, 404)
	noVideo := http.NewServeMux()
	if e = MountScoped(noVideo, s.DB, false, true, false); e != nil {
		t.Fatal(e)
	}
	video := req.Outputs[4].Project
	videoTarget := db.Target{ID: "video", FactID: "date", ProjectID: video.ID, ProjectRevision: 1, PageID: video.Pages[0].ID, Field: "title", Locale: video.Locale}
	offSource := source
	offSource.ID = "unavailable-video"
	call(t, noVideo, "POST", "/api/campaigns", map[string]any{"source": offSource, "targets": []db.Target{videoTarget}}, 404)

	// Edit a real independent layer and lock it through native persistence;
	// previously reviewed source must not update or replace its text.
	changed := info
	changed.Revision = 2
	for i, l := range changed.Pages[0].Layers {
		if l.ID == "step-1" {
			changed.Pages[0].Layers[i].EN = "Intentional local edit"
			changed.Pages[0].Layers[i].Locked = true
		}
	}
	if e = s.Put(t.Context(), changed, 1); e != nil {
		t.Fatal(e)
	}
	ordinary := changed
	ordinary.ID = "independent-locked"
	ordinary.Revision = 1
	if e = s.Put(t.Context(), ordinary, 0); e != nil {
		t.Fatal(e)
	}
	lockedSource := source
	lockedSource.ID = "locked-source"
	locked := layer
	locked.ProjectID = ordinary.ID
	locked.ProjectRevision = 1
	value := call(t, m, "POST", "/api/campaigns", map[string]any{"source": lockedSource, "targets": []db.Target{locked}}, 201)
	if value.Fields[0].State != "locked" || !value.Fields[0].Locked {
		t.Fatal(value.Fields)
	}
	lockedSource.Revision = 2
	lockedSource.Facts = []campaign.Fact{{ID: "date", Kind: "date", Date: "2027-02-19"}}
	value = call(t, m, "POST", "/api/campaigns/locked-source/correct", lockedSource, 201)
	if value.Impacts[0].State != "conflict" {
		t.Fatal(value.Impacts)
	}

	// Native editorial saved draft enters awaiting status through its actual
	// canonical domain transition. It is no longer a writable target.
	candidate := article
	candidate.Site = "https://school.example.invalid"
	candidate.ScheduledAt = time.Now().UTC().Add(time.Hour).Format(time.RFC3339)
	candidate.CMS = "manual"
	if e = ed.Write(t.Context(), func(tx editorialport.Transaction) error {
		next, e := article.Revise("save", articles.Decision{Revision: 1}, candidate, time.Now())
		if e != nil {
			return e
		}
		return tx.Save(t.Context(), next, time.Now())
	}); e != nil {
		t.Fatal(e)
	}
	if e = ed.Write(t.Context(), func(tx editorialport.Transaction) error {
		old, e := tx.Load(t.Context(), article.ID)
		if e != nil {
			return e
		}
		next, e := old.Revise("submit", articles.Decision{Revision: old.Revision}, articles.Article{}, time.Now())
		if e != nil {
			return e
		}
		return tx.Save(t.Context(), next, time.Now())
	}); e != nil {
		t.Fatal(e)
	}
	queued, e := ed.Load(t.Context(), article.ID)
	if e != nil {
		t.Fatal(e)
	}
	// New source must not link a non-draft block as editable.
	badSource := source
	bad = block
	bad.ProjectRevision = queued.Revision
	call(t, m, "POST", "/api/campaigns", map[string]any{"source": badSource, "targets": []db.Target{bad}, "originDraftSetId": req.ID}, 409)
	newer := source
	newer.Revision = 2
	newer.Facts = []campaign.Fact{{ID: "date", Kind: "date", Date: "2027-02-19"}}
	v = call(t, m, "POST", "/api/campaigns/"+source.ID+"/correct", newer, 201)
	if v.Origin == nil || *v.Origin != pending.Origin {
		t.Fatal("origin changed", v.Origin)
	}
	if len(v.Impacts) != 4 || v.Impacts[0].State != "conflict" || v.Impacts[1].State != "review" || v.Impacts[2].State != "conflict" || v.Impacts[3].State != "review" {
		t.Fatal(v.Impacts)
	}
	if v.Fields[0].Value == nil || *v.Fields[0].Value != "Intentional local edit" || !v.Fields[0].Locked || v.Fields[0].Revision != 2 || v.Fields[2].NativeStatus != "awaiting" || !v.Fields[2].Locked {
		t.Fatal(v.Fields)
	}
	after, e := s.Get(t.Context(), info.ID)
	if e != nil || !reflect.DeepEqual(after, changed) {
		t.Fatal("changed target", e)
	}
	afterArticle, e := ed.Load(t.Context(), article.ID)
	if e != nil || !reflect.DeepEqual(afterArticle, queued) {
		t.Fatal("article mutation", e)
	}
	afterBook, e := ed.Load(t.Context(), book.ID)
	if e != nil || !reflect.DeepEqual(afterBook, book) {
		t.Fatal("book mutation", e)
	}
	afterDiagram, e := s.Get(t.Context(), diagram.ID)
	if e != nil || !reflect.DeepEqual(afterDiagram, diagram) {
		t.Fatal("diagram mutation", e)
	}
}

func TestUnappliedTwoCorrectionsAfterRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "local.db")
	s, e := sqlite.Open(path)
	if e != nil {
		t.Fatal(e)
	}
	defer func() { s.DB.Close() }()
	if e = migrations.SQLitePublishing(s.DB); e != nil {
		t.Fatal(e)
	}
	p := doc("april", false)
	p.Pages[0].EN.Title = "Open day 10 April"
	local := "Adaptation locale : 10 avril"
	p.Pages[0].CopyOverrides["square"]["fr"]["title"] = project.CopyVariant{Value: &local}
	if e = s.Put(t.Context(), p, 0); e != nil {
		t.Fatal(e)
	}
	baseline, e := s.Get(t.Context(), p.ID)
	if e != nil {
		t.Fatal(e)
	}
	var pixel bytes.Buffer
	if e = png.Encode(&pixel, image.NewRGBA(image.Rect(0, 0, 8, 8))); e != nil {
		t.Fatal(e)
	}
	data := "data:image/png;base64," + base64.StdEncoding.EncodeToString(pixel.Bytes())
	now := time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC)
	q := publishing.Queue{Store: publishingdb.New(s.DB), Now: func() time.Time { return now }}
	job := publishing.Snapshot{ID: "frozen-april", Channel: "linkedin", Project: p.Name, Caption: "Historical 10 April", Alt: "Synthetic", Image: data, Review: &publishing.ApprovalSource{ProjectID: p.ID, PageID: p.Pages[0].ID, Revision: 1, Audience: "limited"}}
	if _, e = q.Schedule(t.Context(), job); e != nil {
		t.Fatal(e)
	}
	rows, e := q.Store.List(t.Context())
	if e != nil || len(rows) != 1 || rows[0].Approval == nil {
		t.Fatal(rows, e)
	}
	if _, e = q.Approve(t.Context(), job.ID, rows[0].Approval.Fingerprint, "Synthetic reviewer", true); e != nil {
		t.Fatal(e)
	}
	if e = q.Store.ConfirmManual(t.Context(), job.ID, now, ""); e != nil {
		t.Fatal(e)
	}
	original, e := q.Store.List(t.Context())
	if e != nil {
		t.Fatal(e)
	}
	source := campaign.Snapshot{ID: "april-source", Revision: 1, Facts: []campaign.Fact{{ID: "date", Kind: "date", Date: "2027-04-10"}}}
	en := db.Target{ID: "en", FactID: "date", ProjectID: p.ID, ProjectRevision: 1, PageID: p.Pages[0].ID, Field: "title", Locale: "en"}
	fr := en
	fr.ID = "fr"
	fr.Locale = "fr"
	frozen := en
	frozen.ID = "frozen"
	frozen.FrozenReleaseID = job.ID
	m := http.NewServeMux()
	if e = Mount(m, s.DB, false); e != nil {
		t.Fatal(e)
	}
	call(t, m, "POST", "/api/campaigns", map[string]any{"source": source, "targets": []db.Target{en, fr, frozen}}, 201)
	second := source
	second.Revision = 2
	second.Facts = []campaign.Fact{{ID: "date", Kind: "date", Date: "2027-04-17"}}
	v := call(t, m, "POST", "/api/campaigns/april-source/correct", second, 201)
	if v.Impacts[0].State != "review" || v.Impacts[0].Before != "2027-04-10" || *v.Fields[0].Value != "Open day 10 April" {
		t.Fatal(v)
	}
	s.DB.Close()
	s, e = sqlite.Open(path)
	if e != nil {
		t.Fatal(e)
	}
	m = http.NewServeMux()
	if e = Mount(m, s.DB, false); e != nil {
		t.Fatal(e)
	}
	third := source
	third.Revision = 3
	third.Facts = []campaign.Fact{{ID: "date", Kind: "date", Date: "2027-04-24"}}
	v = call(t, m, "POST", "/api/campaigns/april-source/correct", third, 201)
	if v.Impacts[0].State != "conflict" || v.Impacts[0].Before != "2027-04-17" || v.Impacts[0].After != "2027-04-24" || *v.Fields[0].Value != "Open day 10 April" || v.Fields[0].Revision != 1 {
		t.Fatal(v)
	}
	if v.Impacts[1].State != "override" || !v.Fields[1].Override || *v.Fields[1].Value != local || v.Impacts[2].State != "frozen" || !v.Fields[2].FrozenVerified {
		t.Fatal(v)
	}
	after, e := s.Get(t.Context(), p.ID)
	if e != nil || !reflect.DeepEqual(baseline, after) {
		t.Fatal("target changed", e)
	}
	latest, e := publishingdb.New(s.DB).List(t.Context())
	if e != nil || !reflect.DeepEqual(original, latest) {
		t.Fatal("frozen receipt changed", e)
	}
	var image string
	if e = s.DB.QueryRow("SELECT image FROM deliveries WHERE id=?", job.ID).Scan(&image); e != nil || image != data {
		t.Fatal("frozen bytes changed", e)
	}
}
