package sqlite_test

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/adapters/httpapi"
	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func TestDeviceHistory(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "history.db")
	store, err := sqlite.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { store.DB.Close() }()
	app := application.ProjectService{Repo: store, Now: time.Now}
	p := project.Project{ID: "draft", Schema: 2, Name: "Original", Locale: "en", Format: "story", Pages: []project.Page{{ID: "first", Zoom: 100, Size: 58, Duration: 5, Accent: "silver", Align: "left", Logo: "none"}}}
	save := func(doc project.Project) project.Project {
		t.Helper()
		row, err := app.Save(ctx, doc)
		if err != nil {
			t.Fatal(err)
		}
		doc.Revision = row.Revision
		doc.Updated = row.Updated
		return doc
	}
	p = save(p)
	p.Name = "Current"
	p = save(p)
	if _, err := app.Save(ctx, project.Project{ID: p.ID, Schema: 2, Name: "Stale", Revision: 1, Pages: p.Pages, Locale: p.Locale, Format: p.Format}); err == nil {
		t.Fatal("stale save accepted")
	}
	if err := store.DB.Close(); err != nil {
		t.Fatal(err)
	}
	store, err = sqlite.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	app.Repo = store
	mux := http.NewServeMux()
	httpapi.Mount(mux, app, nil)
	get := func(suffix string, status int, target any) {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest("GET", "/api/projects/draft/history"+suffix, nil))
		if rec.Code != status {
			t.Fatalf("%s: %d", suffix, rec.Code)
		}
		if target != nil {
			if err := json.Unmarshal(rec.Body.Bytes(), target); err != nil {
				t.Fatal(err)
			}
		}
	}
	var versions []projectsync.Version
	get("", 200, &versions)
	if len(versions) != 1 || versions[0].Revision != 1 {
		t.Fatalf("unexpected archive %+v", versions)
	}
	for _, path := range []string{"projects/draft/history", "projects/draft/history/1"} {
		if syncservice.ResourceAction("GET", path) != "revisions.read" {
			t.Fatal("missing history permission", path)
		}
	}
	var old project.Project
	get("/1", 200, &old)
	if old.Name != "Original" || old.ID != p.ID || old.Revision != 1 {
		t.Fatal(old.Name)
	}
	get("/0", 400, nil)
	get("/3", 404, nil)
	old.Revision = p.Revision
	p = save(old)
	get("/2", 200, &old)
	if old.Name != "Current" {
		t.Fatal("restore lost prior head")
	}
	for i := 0; i < 25; i++ {
		p.Name = fmt.Sprint("Change ", i)
		p = save(p)
	}
	get("", 200, &versions)
	if len(versions) != 20 || versions[0].Revision != p.Revision-1 {
		t.Fatal(versions)
	}
	get("/1", 404, nil)
	if err := app.Delete(ctx, p.ID, p.Revision); err != nil {
		t.Fatal(err)
	}
	get("", 404, nil)
	p.Revision = 0
	p = save(p)
	get("", 200, &versions)
	if len(versions) > 0 {
		t.Fatal("ID reuse leaked history")
	}
	app.Owner = true
	p.OwnerRestricted = true
	p = save(p)
	get("", 403, nil)
}
