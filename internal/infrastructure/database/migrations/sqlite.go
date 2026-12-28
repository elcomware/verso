// Package migrations manages the idempotent project-store schemas. Existing
// profiles predate a version ledger and must continue to open in older builds.
package migrations

import "database/sql"

// SQLiteProjects also upgrades profiles created before optional project sync.
// Preserve column order for existing positional inserts.
func SQLiteProjects(db *sql.DB) error {
	_, err := db.Exec(`CREATE TABLE IF NOT EXISTS projects (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		revision INTEGER NOT NULL,
		updated INTEGER NOT NULL,
		document BLOB NOT NULL
	);
	CREATE TABLE IF NOT EXISTS project_library (
		id TEXT PRIMARY KEY,
		revision INTEGER NOT NULL,
		format TEXT NOT NULL,
		content_type TEXT NOT NULL
	);
	CREATE TRIGGER IF NOT EXISTS drop_library_entry AFTER DELETE ON projects
		BEGIN DELETE FROM project_library WHERE id=OLD.id; END;
	CREATE TABLE IF NOT EXISTS project_sync (
		id TEXT PRIMARY KEY,
		local INTEGER NOT NULL,
		cloud INTEGER NOT NULL,
		enabled INTEGER NOT NULL
	)`)
	return err
}

// SQLiteBinding belongs only to the local queue of a PostgreSQL rehearsal.
func SQLiteBinding(db *sql.DB) error {
	_, err := db.Exec(`CREATE TABLE IF NOT EXISTS stage_binding (
		slot INTEGER PRIMARY KEY CHECK(slot=1),
		cluster TEXT NOT NULL,
		workspace TEXT NOT NULL
	)`)
	return err
}
