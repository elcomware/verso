package hosted

import (
	"bytes"
	"database/sql"
	"errors"
	"testing"

	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	"github.com/elcomware/verso/internal/ports/projectsync"
	_ "modernc.org/sqlite"
)

func TestWorkspaceRevisionAndTombstone(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	defer db.Close()
	if err = migrations.SQLiteAccounts(db); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("INSERT INTO accounts VALUES ('a','one@example.test'),('b','two@example.test')"); err != nil {
		t.Fatal(err)
	}
	store := New(db)
	ctx := t.Context()
	first := []byte(`{"updated":"2026-03-15T13:14:15Z"}`)
	write := projectsync.ProjectWrite{Workspace: "a", Author: "a", ID: "one", Capacity: 1, Document: first}
	if err = store.Commit(ctx, write); err != nil {
		t.Fatal(err)
	}
	if err = store.Commit(ctx, write); !errors.Is(err, projectsync.ErrChanged) {
		t.Fatalf("duplicate: %v", err)
	}
	write.ID = "two"
	if err = store.Commit(ctx, write); !errors.Is(err, projectsync.ErrProjectLimit) {
		t.Fatalf("quota: %v", err)
	}
	write.ID = "one"
	write.Expected = 1
	write.Document = []byte(`{"updated":"2026-03-15T13:15:15Z"}`)
	if err = store.Commit(ctx, write); err != nil {
		t.Fatal(err)
	}
	if _, err = store.Current(ctx, "a", "one", 1); !errors.Is(err, projectsync.ErrNotFound) {
		t.Fatalf("stale revision: %v", err)
	}
	versions, err := store.Versions(ctx, "a", "one", "one@example.test")
	if err != nil || len(versions) != 2 || versions[0].Revision != 2 || versions[1].Revision != 1 || versions[1].Author != "one@example.test" {
		t.Fatal(versions, err)
	}
	if raw, err := store.Version(ctx, "a", "one", 1); err != nil || !bytes.Equal(raw, first) {
		t.Fatal("archive", err)
	}
	if _, err = store.Version(ctx, "b", "one", 1); !errors.Is(err, projectsync.ErrNotFound) {
		t.Fatalf("other workspace: %v", err)
	}
	write.Expected = 2
	write.Document = nil
	if err = store.Commit(ctx, write); err != nil {
		t.Fatal(err)
	}
	if versions, err = store.Versions(ctx, "a", "one", ""); err != nil || len(versions) != 0 {
		t.Fatal("deleted history", err)
	}
	index, err := store.Index(ctx, "a")
	if err != nil || len(index) != 1 || !index[0].Deleted || index[0].Revision != 3 {
		t.Fatal(index, err)
	}
	write.Expected = 0
	write.Document = first
	if err = store.Commit(ctx, write); !errors.Is(err, projectsync.ErrChanged) {
		t.Fatalf("revived deletion: %v", err)
	}
}
