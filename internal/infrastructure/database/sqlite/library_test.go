package sqlite_test

import (
	"errors"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
)

func TestLibraryCategoryTracksRevisionWithoutEditingDraft(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "verso.db")
	store, err := sqlite.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer store.DB.Close()
	app := application.ProjectService{Repo: store, Now: time.Now}
	p := project.Project{ID: "new", Schema: 2, Name: "Untitled", Locale: "en", Format: "custom-1400x900", ContentType: "diagram",
		Pages: []project.Page{{ID: "first", Zoom: 100, Size: 58, Duration: 5, Accent: "silver", Align: "left", Logo: "none"}}}
	peek := func(expect project.Summary) {
		t.Helper()
		got, err := app.List(ctx)
		if err != nil || len(got) != 1 || got[0].Format != expect.Format || got[0].ContentType != expect.ContentType || got[0].Revision != expect.Revision || got[0].Updated.UnixMilli() != expect.Updated.UnixMilli() {
			t.Fatal("wrong summary", got, err)
		}
	}
	meta, err := app.Save(ctx, p)
	if err != nil || meta.ContentType != "diagram" || meta.Format != p.Format {
		t.Fatal(meta, err)
	}
	peek(meta)
	peek(meta)
	p.Revision, p.Updated = meta.Revision, meta.Updated
	if got, err := app.Load(ctx, p.ID); err != nil || !reflect.DeepEqual(p, got) {
		t.Fatal("index changed project", got, err)
	}
	p.Format = "story"
	p.VideoProject = true
	meta, err = app.Save(ctx, p)
	if err != nil || meta.ContentType != "video" || meta.Format != p.Format {
		t.Fatal(meta, err)
	}
	peek(meta)
	p.ContentType = "book"
	if _, err := app.Save(ctx, p); !errors.Is(err, project.ErrInvalid) {
		t.Fatal("invalid visual category accepted", err)
	}
	peek(meta)
	if err := app.Delete(ctx, p.ID, meta.Revision); err != nil {
		t.Fatal(err)
	}
	var n int
	if err := store.DB.QueryRow("SELECT count(*) FROM project_library").Scan(&n); err != nil || n != 0 {
		t.Fatal("orphaned metadata", err, n)
	}
}

func TestExistingLibraryBackfill(t *testing.T) {
	store, err := sqlite.Open(filepath.Join(t.TempDir(), "verso.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer store.DB.Close()
	cases := []struct{ key, kind, pages string }{
		{"a", "poster", `[{}]`},
		{"b", "video", `[{"edition":"motion-recap"}]`},
		{"c", "carousel", `[{},{}]`},
		{"d", "diagram", `[{"layers":[{"id":"Category"},{"id":"Header-rule"}]}]`},
		{"e", "infographic", `[{"layers":[{"id":"Type"},{"id":"Footer-rule"}]}]`},
		{"f", "diagram", `[{"layers":[{"id":"Map-1"},{"id":"Map-9","name":"Number","en":"1"}]}]`},
		{"g", "infographic", `[{"layers":[{"id":"Map-1"},{"id":"Map-9","name":"Number","en":"01"}]}]`},
		{"h", "video", `[{},{"timing":{"source":{"asset":"clip"}}}]`},
	}
	for _, tc := range cases {
		data := []byte(`{"format":"square","pages":` + tc.pages + "}")
		if _, err := store.DB.Exec("INSERT INTO projects VALUES(?, 'User title', 2, 100, ?)", tc.key, data); err != nil {
			t.Fatal(err)
		}
	}
	for range 2 {
		rows, err := store.All(t.Context())
		if err != nil || len(rows) != len(cases) {
			t.Fatal("missing rows", err, rows)
		}
		for i, v := range rows {
			if v.ID != cases[i].key || v.ContentType != cases[i].kind || v.Format != "square" {
				t.Fatalf("%s: got %+v, want %s", cases[i].key, v, cases[i].kind)
			}
		}
		var n int
		if err := store.DB.QueryRow("SELECT count(*) FROM project_library").Scan(&n); err != nil || n != len(rows) {
			t.Fatal("metadata not cached", n, err)
		}
	}
}
