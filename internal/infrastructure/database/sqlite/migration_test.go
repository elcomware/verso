package sqlite_test

import (
	"database/sql"
	"path/filepath"
	"testing"

	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
)

func TestLegacyProfileKeepsDraftAndSyncState(t *testing.T) {
	path := filepath.Join(t.TempDir(), "studio.db")
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	// A project created before project_sync existed.
	if _, err := db.Exec(`CREATE TABLE projects(id TEXT PRIMARY KEY, name TEXT NOT NULL,
		revision INTEGER NOT NULL, updated INTEGER NOT NULL, document BLOB NOT NULL);
		INSERT INTO projects VALUES('saved','Original',8,123,X'010203')`); err != nil {
		db.Close()
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	for n := 0; n < 2; n++ {
		store, err := sqlite.Open(path)
		if err != nil {
			t.Fatal(err)
		}
		db := store.DB
		var count int
		if err := db.QueryRow(`SELECT count(*) FROM sqlite_master WHERE type='table'`).Scan(&count); err != nil || count != 4 {
			t.Fatal("unexpected tables in a regular profile", count, err)
		}
		if err := db.QueryRow(`SELECT count(*) FROM project_history`).Scan(&count); err != nil || count != 0 {
			t.Fatal("migration fabricated old versions", count, err)
		}
		if err := db.QueryRow(`SELECT count(*) FROM projects WHERE name='Original' AND document=X'010203'`).Scan(&count); err != nil || count != 1 {
			t.Fatal("changed existing document", err)
		}
		changes, err := store.Changes(t.Context(), "")
		change := changes["saved"]
		if err != nil || len(changes) != 1 || change.Current != 8 || change.Enabled != (n == 1) {
			t.Fatal("incorrect draft state after migration", change, err)
		}
		if n == 0 {
			if err := store.Consent(t.Context(), "saved", 8, true); err != nil {
				t.Fatal(err)
			}
		}
		if err := db.Close(); err != nil {
			t.Fatal(err)
		}
	}
}
