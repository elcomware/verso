package database

import (
	"database/sql"
	"path/filepath"
	"testing"

	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
	"github.com/elcomware/verso/internal/ports/hosting"
)

// Exercise the database binding statements on local fixtures. The optional
// postgres integration suite covers the actual driver, cluster and restore.
func TestStageBindingSurvivesReopenAndRejectsAnotherCluster(t *testing.T) {
	folder := t.TempDir()
	open := func(name string) *sql.DB {
		t.Helper()
		s, err := sqlite.Open(filepath.Join(folder, name))
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { s.DB.Close() })
		return s.DB
	}
	cluster, queue := open("cluster"), open("queue")
	id, err := (Server{}).StageIdentity(t.Context(), cluster)
	if err != nil || id == "" {
		t.Fatal("failed to initialise staging identity", err)
	}
	key, err := (Server{}).StageWorkspace(queue, id)
	if err != nil || key == "" {
		t.Fatal("failed to initialise queue binding", err)
	}
	cluster.Close()
	queue.Close()
	cluster, queue = open("cluster"), open("queue")
	if got, err := (Server{}).StageIdentity(t.Context(), cluster); err != nil || got != id {
		t.Fatal("cluster identity changed", err)
	}
	if got, err := (Server{}).StageWorkspace(queue, "another"); err != hosting.ErrStageOpen || got != "" {
		t.Fatal("queue silently switched clusters")
	}
	if got, err := (Server{}).StageWorkspace(queue, id); err != nil || got != key {
		t.Fatal("lost original binding", err)
	}
	if got, err := (Server{}).StageWorkspace(open("other"), id); err != nil || got == key {
		t.Fatal("workspaces reused a binding", err)
	}
}
