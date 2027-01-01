package draftset

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/elcomware/verso/internal/domain/draftset"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/database/editorial"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
)

func fixture(t *testing.T) draftset.Request {
	t.Helper()
	raw, e := os.ReadFile("../../domain/draftset/testdata/agent-v1-en.json")
	if e != nil {
		t.Fatal(e)
	}
	var r draftset.Request
	if e = json.Unmarshal(raw, &r); e != nil {
		t.Fatal(e)
	}
	return r
}
func call(t *testing.T, m *http.ServeMux, method, path string, body any, want int) draftset.Receipt {
	t.Helper()
	data, _ := json.Marshal(body)
	r := httptest.NewRequest(method, path, bytes.NewReader(data))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	m.ServeHTTP(w, r)
	if w.Code != want {
		t.Fatalf("%s %s: %d %s", method, path, w.Code, w.Body.String())
	}
	if w.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("cache")
	}
	var v draftset.Receipt
	if want < 300 && json.Unmarshal(w.Body.Bytes(), &v) != nil {
		t.Fatal(w.Body.String())
	}
	return v
}
func TestActualSevenNativeDraftsAtomicReplay(t *testing.T) {
	path := filepath.Join(t.TempDir(), "work.db")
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
		if e := Mount(m, s.DB, func(context.Context) plans.Rules { return rules }, true, true); e != nil {
			t.Fatal(e)
		}
		return m
	}
	count := func(table string) int {
		t.Helper()
		var n int
		if e := s.DB.QueryRow("SELECT count(*) FROM " + table).Scan(&n); e != nil {
			t.Fatal(e)
		}
		return n
	}
	m := open()
	r := fixture(t)
	call(t, m, "POST", "/api/draft-sets", r, 403)
	rules = plans.Default().Matrix[plans.Free]
	call(t, m, "POST", "/api/draft-sets/mixed", r, 403)
	rules = plans.Default().Matrix[plans.Ultimate]
	rules["projects"] = 6
	call(t, m, "POST", "/api/draft-sets/mixed", r, 403)
	rules = plans.Default().Matrix[plans.Ultimate]
	rules["video.scenes"] = 2
	call(t, m, "POST", "/api/draft-sets/mixed", r, 403)
	rules = plans.Default().Matrix[plans.Ultimate]
	// Fail in the SECOND native store, after project inserts and first doc.
	if _, e = s.DB.Exec("CREATE TRIGGER fail_book BEFORE INSERT ON articles WHEN json_extract(NEW.summary,'$.kind')='book' BEGIN SELECT RAISE(ABORT,'injected'); END"); e != nil {
		t.Fatal(e)
	}
	call(t, m, "POST", "/api/draft-sets/mixed", r, 500)
	if count("projects") != 0 || count("articles") != 0 || count("reviewed_draft_sets") != 0 {
		t.Fatal("partial write")
	}
	if _, e = s.DB.Exec("DROP TRIGGER fail_book"); e != nil {
		t.Fatal(e)
	}
	receipt := call(t, m, "POST", "/api/draft-sets/mixed", r, 201)
	if len(receipt.Outputs) != 7 || count("projects") != 5 || count("articles") != 2 || count("reviewed_draft_sets") != 1 {
		t.Fatal(receipt)
	}
	ad, e := editorial.Open(s.DB)
	if e != nil {
		t.Fatal(e)
	}
	for _, o := range r.Outputs {
		if o.Project != nil {
			actual, e := s.Get(t.Context(), o.ID)
			if e != nil || actual.Revision != 1 || actual.ID != o.ID || !reflect.DeepEqual(actual.Pages, o.Project.Pages) {
				t.Fatal("native project", o.Kind, e)
			}
		} else {
			actual, e := ad.Load(t.Context(), o.ID)
			if e != nil || actual.Status != "draft" || actual.Revision != 1 || actual.Site != "" || actual.ScheduledAt != "" || actual.Receipt != "" || !reflect.DeepEqual(actual.Blocks, o.Document.Blocks) || !reflect.DeepEqual(actual.Editorial, o.Document.Editorial) {
				t.Fatal("native document", o.Kind, e)
			}
		}
	}
	if got := call(t, m, "POST", "/api/draft-sets/mixed", r, 201); !reflect.DeepEqual(receipt, got) {
		t.Fatal("idempotence")
	}
	s.DB.Close()
	s, e = sqlite.Open(path)
	if e != nil {
		t.Fatal(e)
	}
	m = open()
	if got := call(t, m, "GET", "/api/draft-sets/"+r.ID, nil, 200); !reflect.DeepEqual(receipt, got) {
		t.Fatal("reopen")
	}
	if got := call(t, m, "POST", "/api/draft-sets/mixed", r, 201); !reflect.DeepEqual(receipt, got) {
		t.Fatal("replay")
	}
	// Exact own receipt only; changed candidate with same request ID conflicts.
	r.Source.Revision++
	call(t, m, "POST", "/api/draft-sets/mixed", r, 409)
	r = fixture(t)
	r.ID = "other-request"
	call(t, m, "POST", "/api/draft-sets/mixed", r, 409)
	r.Source.ID = "other-source"
	call(t, m, "POST", "/api/draft-sets/mixed", r, 409)
	if count("projects") != 5 || count("articles") != 2 || count("reviewed_draft_sets") != 1 {
		t.Fatal("duplicate")
	}
	// Current native owner restriction supersedes historical receipt visibility.
	first, e := s.Get(t.Context(), receipt.Outputs[0].ID)
	if e != nil {
		t.Fatal(e)
	}
	first.OwnerRestricted = true
	first.Revision++
	if e = s.Put(t.Context(), first, 1); e != nil {
		t.Fatal(e)
	}
	call(t, m, "GET", "/api/draft-sets/"+receipt.ID, nil, 403)
	other, e := sqlite.Open(filepath.Join(t.TempDir(), "foreign.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer other.DB.Close()
	foreign := http.NewServeMux()
	if e = Mount(foreign, other.DB, func(context.Context) plans.Rules { return rules }, true, true); e != nil {
		t.Fatal(e)
	}
	call(t, foreign, "GET", "/api/draft-sets/"+receipt.ID, nil, 404)
}
