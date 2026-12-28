package publishingdb_test

import (
	"database/sql"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
	_ "modernc.org/sqlite"
)

func queueDB(t *testing.T) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return db
}

func TestRepositoryReopenPreservesDeliveryAndExcludesRehearsals(t *testing.T) {
	db := queueDB(t)
	repo := publishingdb.New(db)
	if err := repo.Migrate(); err != nil {
		t.Fatal(err)
	}
	now := time.Date(2027, 1, 3, 20, 0, 0, 0, time.UTC)
	job := core.Snapshot{ID: "delivery", Channel: "instagram", Project: "Campaign", Caption: "Review", ScheduledAt: now.Add(time.Hour), Image: "saved image"}
	if err := repo.Schedule(t.Context(), job, now); err != nil {
		t.Fatal(err)
	}
	reopened := publishingdb.New(db)
	if err := reopened.Migrate(); err != nil {
		t.Fatal(err)
	}
	if err := reopened.Advance(t.Context(), job.ScheduledAt); err != nil {
		t.Fatal(err)
	}
	if count, err := reopened.Due(t.Context()); err != nil || count != 1 {
		t.Fatal("due count", count, err)
	}
	if media, err := reopened.Media(t.Context(), job.ID); err != nil || media != job.Image {
		t.Fatal(media, err)
	}
	var tables int
	if err := db.QueryRow("SELECT count(*) FROM sqlite_schema WHERE type='table' AND name IN ('linkedin_trial_images','instagram_trials','instagram_trial_media')").Scan(&tables); err != nil || tables != 0 {
		t.Fatal("trial schema in regular queue", tables, err)
	}
}

func TestFailedQueueMigrationRollsBackAndCanRetry(t *testing.T) {
	db := queueDB(t)
	// A pre-existing view conflicts with the approval table late in setup.
	if _, err := db.Exec("CREATE VIEW delivery_approvals AS SELECT 'existing' AS marker"); err != nil {
		t.Fatal(err)
	}
	repo := publishingdb.New(db)
	if err := repo.Migrate(); err == nil {
		t.Fatal("expected migration failure")
	}
	var tables int
	if err := db.QueryRow("SELECT count(*) FROM sqlite_schema WHERE type='table'").Scan(&tables); err != nil || tables != 0 {
		t.Fatal("partial migration", tables, err)
	}
	if _, err := db.Exec("DROP VIEW delivery_approvals"); err != nil {
		t.Fatal(err)
	}
	if err := repo.Migrate(); err != nil {
		t.Fatal(err)
	}
}
