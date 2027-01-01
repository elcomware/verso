package draftset

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/articles"
	core "github.com/elcomware/verso/internal/domain/draftset"
	"github.com/elcomware/verso/internal/domain/plans"
	db "github.com/elcomware/verso/internal/infrastructure/database/draftset"
	"github.com/elcomware/verso/internal/infrastructure/database/editorial"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
	editorialport "github.com/elcomware/verso/internal/ports/editorial"
)

func readDiscovery(t *testing.T, m *http.ServeMux, path string, want int, out any) {
	t.Helper()
	w := httptest.NewRecorder()
	m.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
	if w.Code != want || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("%s: %d %s", path, w.Code, w.Body.String())
	}
	if want == 204 && w.Body.Len() != 0 {
		t.Fatal("empty latest lookup must not disclose a body")
	}
	if want == 200 {
		// Decode each independent HTTP response into a fresh receiver;
		// absent optionals must not retain the previous reused Go value.
		reflect.ValueOf(out).Elem().SetZero()
		if e := json.Unmarshal(w.Body.Bytes(), out); e != nil {
			t.Fatal(e)
		}
		// Reviewed source contains explicit public-intended brief only. No
		// attached hidden notes, full native body/asset/receipt, or account data.
		if bytes.Contains(w.Body.Bytes(), []byte(`"editorial"`)) || bytes.Contains(w.Body.Bytes(), []byte(`"privateNotes"`)) {
			t.Fatal("private document metadata")
		}
	}
}
func TestDurableDraftSetDiscoveryAndNativeLifecycle(t *testing.T) {
	path := filepath.Join(t.TempDir(), "local.db")
	s, e := sqlite.Open(path)
	if e != nil {
		t.Fatal(e)
	}
	defer func() { s.DB.Close() }()
	if _, e = editorial.Open(s.DB); e != nil {
		t.Fatal(e)
	}
	rules := plans.Default().Matrix[plans.Ultimate]
	open := func() *http.ServeMux {
		m := http.NewServeMux()
		if e = Mount(m, s.DB, func(context.Context) plans.Rules { return rules }, true, true); e != nil {
			t.Fatal(e)
		}
		return m
	}
	m := open()
	r := fixture(t)
	readDiscovery(t, m, "/api/draft-sets/source/"+r.Source.ID, 204, nil)
	readDiscovery(t, m, fmt.Sprintf("/api/draft-sets/source/%s/revision/%d", r.Source.ID, r.Source.Revision), 404, nil)
	receipt := call(t, m, "POST", "/api/draft-sets/mixed", r, 201)
	var manifest db.Manifest
	readDiscovery(t, m, "/api/draft-sets/manifest/"+r.ID, 200, &manifest)
	if !reflect.DeepEqual(manifest.Receipt, receipt) || !reflect.DeepEqual(manifest.Source, r.Source) || len(manifest.Outputs) != 7 {
		t.Fatal(manifest)
	}
	for _, v := range manifest.Outputs {
		if v.State != "current" || v.CurrentRevision == nil || *v.CurrentRevision != 1 {
			t.Fatal(v)
		}
	}
	var page db.Page
	readDiscovery(t, m, "/api/draft-sets", 200, &page)
	if len(page.Items) != 1 || page.Items[0].SourceID != r.Source.ID || page.Items[0].Title != r.Source.Title {
		t.Fatal(page)
	}
	s.DB.Close()
	s, e = sqlite.Open(path)
	if e != nil {
		t.Fatal(e)
	}
	m = open()
	var fromSource db.Manifest
	readDiscovery(t, m, "/api/draft-sets/source/"+r.Source.ID, 200, &fromSource)
	if !reflect.DeepEqual(manifest, fromSource) {
		t.Fatal("reopen source")
	}
	readDiscovery(t, m, fmt.Sprintf("/api/draft-sets/source/%s/revision/%d", r.Source.ID, r.Source.Revision), 200, &fromSource)
	if !reflect.DeepEqual(manifest, fromSource) {
		t.Fatal("exact revision")
	}
	readDiscovery(t, m, "/api/draft-sets/source/"+r.Source.ID+"/revision/0", 400, nil)
	readDiscovery(t, m, "/api/draft-sets/source/"+r.Source.ID+"/revision/9", 404, nil)
	// Genuine normal project save changes revision. Native delete and reuse
	// of the ID must never resurrect the old manifest output.
	first, e := s.Get(t.Context(), receipt.Outputs[0].ID)
	if e != nil {
		t.Fatal(e)
	}
	first.Revision = 2
	first.Name = "Edited actual draft"
	if e = s.Put(t.Context(), first, 1); e != nil {
		t.Fatal(e)
	}
	readDiscovery(t, m, "/api/draft-sets/manifest/"+r.ID, 200, &manifest)
	if manifest.Outputs[0].State != "stale" || *manifest.Outputs[0].CurrentRevision != 2 {
		t.Fatal(manifest.Outputs[0])
	}
	second, e := s.Get(t.Context(), receipt.Outputs[1].ID)
	if e != nil {
		t.Fatal(e)
	}
	if e = s.Remove(t.Context(), second.ID, 1); e != nil {
		t.Fatal(e)
	}
	replacement := r
	replacement.ID = "new-set"
	replacement.Source.ID = "new-source"
	replacement.Source.RequestedKinds = []string{"carousel"}
	replacement.Source.Variants = []core.Variant{r.Source.Variants[1]}
	replacement.Outputs = []core.Output{r.Outputs[1]}
	call(t, m, "POST", "/api/draft-sets", replacement, 409)
	second.Name = "Unrelated reused ID"
	if e = s.Put(t.Context(), second, 0); e != nil {
		t.Fatal(e)
	}
	// Actual canonical article tombstone.
	ad, e := editorial.Open(s.DB)
	if e != nil {
		t.Fatal(e)
	}
	articleID := receipt.Outputs[5].ID
	if e = ad.Write(t.Context(), func(tx editorialport.Transaction) error {
		old, e := tx.Load(t.Context(), articleID)
		if e != nil {
			return e
		}
		next, e := old.Revise("delete", articles.Decision{Revision: old.Revision}, articles.Article{}, time.Now())
		if e != nil {
			return e
		}
		return tx.Save(t.Context(), next, time.Now())
	}); e != nil {
		t.Fatal(e)
	}
	readDiscovery(t, m, "/api/draft-sets/manifest/"+r.ID, 200, &manifest)
	if manifest.Outputs[1].State != "deleted" || manifest.Outputs[1].CurrentRevision != nil || manifest.Outputs[5].State != "deleted" {
		t.Fatal(manifest.Outputs[1])
	}
	// Same receipt remains immutable and repeated POST cannot resurrect.
	if got := call(t, m, "POST", "/api/draft-sets/mixed", r, 201); !reflect.DeepEqual(receipt, got) {
		t.Fatal(got)
	}
	first.OwnerRestricted = true
	first.Revision = 3
	if e = s.Put(t.Context(), first, 2); e != nil {
		t.Fatal(e)
	}
	readDiscovery(t, m, "/api/draft-sets/manifest/"+r.ID, 403, nil)
	readDiscovery(t, m, "/api/draft-sets/source/"+r.Source.ID, 403, nil)
	readDiscovery(t, m, "/api/draft-sets", 200, &page)
	if len(page.Items) != 0 || page.Next != "" {
		t.Fatal(page)
	}
}

func TestScopedDraftSetDiscoveryPaginationAndLegacy(t *testing.T) {
	s, e := sqlite.Open(filepath.Join(t.TempDir(), "local.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer s.DB.Close()
	if _, e = editorial.Open(s.DB); e != nil {
		t.Fatal(e)
	}
	rules := plans.Default().Matrix[plans.Ultimate]
	m := http.NewServeMux()
	if e = Mount(m, s.DB, func(context.Context) plans.Rules { return rules }, true, true); e != nil {
		t.Fatal(e)
	}
	base := fixture(t)
	// Real native creates with current unique reserved IDs, project-only
	// first kind; no duplicate projects, no external dispatch.
	var ids []string
	for i := 0; i < 32; i++ {
		r := base
		r.ID = fmt.Sprintf("set_%02d", i)
		r.Source.ID = fmt.Sprintf("source_%02d", i)
		r.Source.RequestedKinds = []string{"post"}
		r.Source.Variants = append([]core.Variant(nil), base.Source.Variants[:1]...)
		o := base.Outputs[0]
		p := *o.Project
		p.ID = fmt.Sprintf("post_%02d", i)
		o.ID = p.ID
		o.Project = &p
		r.Outputs = []core.Output{o}
		call(t, m, "POST", "/api/draft-sets", r, 201)
		ids = append(ids, r.ID)
	}
	var first, last db.Page
	readDiscovery(t, m, "/api/draft-sets", 200, &first)
	if len(first.Items) != 30 || first.Next != ids[29] {
		t.Fatal(first)
	}
	readDiscovery(t, m, "/api/draft-sets/after/"+first.Next, 200, &last)
	if len(last.Items) != 2 || last.Next != "" || last.Items[0].ID != ids[30] {
		t.Fatal(last)
	}
	// A source correction creates a new reviewed set, never rewrites the
	// old manifest; latest and exact lookup differ deliberately.
	r := base
	r.ID = "set_latest"
	r.Source.ID = "source_01"
	r.Source.Revision = 2
	r.Source.RequestedKinds = []string{"post"}
	r.Source.Variants = []core.Variant{base.Source.Variants[0]}
	o := base.Outputs[0]
	p := *o.Project
	p.ID = "post_latest"
	o.ID = p.ID
	o.Project = &p
	r.Outputs = []core.Output{o}
	call(t, m, "POST", "/api/draft-sets", r, 201)
	var version db.Manifest
	readDiscovery(t, m, "/api/draft-sets/source/source_01", 200, &version)
	if version.Receipt.ID != "set_latest" || version.Receipt.SourceRevision != 2 {
		t.Fatal(version.Receipt)
	}
	readDiscovery(t, m, "/api/draft-sets/source/source_01/revision/1", 200, &version)
	if version.Receipt.ID != "set_01" || version.Receipt.SourceRevision != 1 {
		t.Fatal(version.Receipt)
	}

	// Pre-D2 historical receipt upgrade: preserve source but never guess
	// birth proof or enable old output ID as verified native continuation.
	if _, e = s.DB.Exec("DROP TRIGGER draft_set_output_no_delete; DELETE FROM reviewed_draft_set_outputs WHERE set_id='set_00'"); e != nil {
		t.Fatal(e)
	}
	m = http.NewServeMux()
	if e = Mount(m, s.DB, func(context.Context) plans.Rules { return rules }, true, true); e != nil {
		t.Fatal(e)
	}
	var legacy db.Manifest
	readDiscovery(t, m, "/api/draft-sets/manifest/set_00", 200, &legacy)
	if legacy.Outputs[0].State != "unavailable" || legacy.Outputs[0].Reason != "legacy-unverified" || legacy.Outputs[0].CurrentRevision != nil {
		t.Fatal(legacy.Outputs)
	}
	foreign, e := sqlite.Open(filepath.Join(t.TempDir(), "foreign.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer foreign.DB.Close()
	fm := http.NewServeMux()
	if e = Mount(fm, foreign.DB, func(context.Context) plans.Rules { return rules }, true, true); e != nil {
		t.Fatal(e)
	}
	// The selected foreign workspace has no local receipt: opaque empty,
	// indistinguishable from an unknown source and no source data disclosed.
	readDiscovery(t, fm, "/api/draft-sets/source/source_00", 204, nil)
	readDiscovery(t, fm, "/api/draft-sets/source/unknown", 204, nil)
	readDiscovery(t, fm, "/api/draft-sets/source/source_00/revision/1", 404, nil)
	readDiscovery(t, fm, "/api/draft-sets/manifest/set_00", 404, nil)
	readDiscovery(t, fm, "/api/draft-sets", 200, &first)
	if len(first.Items) != 0 {
		t.Fatal(first)
	}
}
