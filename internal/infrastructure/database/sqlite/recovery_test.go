package sqlite_test

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
)

// Abrupt exit in a subprocess leaves an uncommitted replacement behind.
// An ordinary rollback or graceful database close would conceal this case.
func TestInterruptedSave(t *testing.T) {
	const flag = "STUDIO_TEST_CRASH_WRITER"
	const interrupted = 88
	ctx := t.Context()
	if path := os.Getenv(flag); path != "" {
		store, err := sqlite.Open(path)
		if err != nil {
			t.Fatal(err)
		}
		// The store has one connection. Hold the transaction open across Put.
		if _, err = store.DB.ExecContext(ctx, "BEGIN IMMEDIATE"); err != nil {
			t.Fatal(err)
		}
		draft, err := store.Get(ctx, "sample")
		if err != nil {
			t.Fatal(err)
		}
		draft.Name = "Uncommitted edit"
		draft.Revision = 2
		if err = store.Put(ctx, draft, 1); err != nil {
			t.Fatal(err)
		}
		seen, err := store.Get(ctx, "sample")
		if err != nil || seen.Revision != 2 {
			t.Fatal("replacement never reached SQLite", err)
		}
		os.Exit(interrupted)
	}
	path := filepath.Join(t.TempDir(), "projects.db")
	store, err := sqlite.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	app := application.ProjectService{Repo: store, Now: time.Now}
	draft := project.Project{ID: "sample", Schema: 2, Name: "Keep me", Locale: "fr", Format: "portrait", Pages: []project.Page{{
		ID: "cover", Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver",
		EN: project.Copy{Title: "Saved"}, FR: project.Copy{Title: "Enregistré"},
	}}}
	if _, err = app.Save(ctx, draft); err != nil {
		t.Fatal(err)
	}
	original, err := app.Load(ctx, draft.ID)
	if err != nil {
		t.Fatal(err)
	}
	if err = store.DB.Close(); err != nil {
		t.Fatal(err)
	}
	cmd := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestInterruptedSave$")
	cmd.Env = append(os.Environ(), flag+"="+path)
	output, err := cmd.CombinedOutput()
	var exit *exec.ExitError
	if !errors.As(err, &exit) || exit.ExitCode() != interrupted {
		t.Fatalf("unexpected writer result: %v %s", err, output)
	}
	reopened, err := sqlite.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer reopened.DB.Close()
	app.Repo = reopened
	after, err := app.Load(ctx, draft.ID)
	if err != nil || !reflect.DeepEqual(original, after) {
		t.Fatal("last committed revision was lost", err)
	}
	after.Name = "Recovered"
	if saved, err := app.Save(ctx, after); err != nil || saved.Revision != 2 {
		t.Fatal("cannot resume after crash", saved, err)
	}
}
