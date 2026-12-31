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
	-- A snapshot belongs to the same transaction as the conditional update.
	-- Keep at most 20 previous saves and 32 MiB per project, newest first.
	CREATE TABLE IF NOT EXISTS project_history (
	  id TEXT NOT NULL, revision INTEGER NOT NULL, updated INTEGER NOT NULL,
	  document BLOB NOT NULL, PRIMARY KEY(id,revision)
	);
	CREATE TRIGGER IF NOT EXISTS remember_project AFTER UPDATE OF revision ON projects
	WHEN NEW.revision > OLD.revision
	BEGIN
	  INSERT INTO project_history VALUES(OLD.id,OLD.revision,OLD.updated,OLD.document);
	  DELETE FROM project_history WHERE id=OLD.id AND revision IN (
	    SELECT revision FROM (
	      SELECT revision, row_number() OVER w AS position,
	        sum(length(document)) OVER w AS total
	      FROM project_history WHERE id=OLD.id WINDOW w AS (ORDER BY revision DESC)
	    ) WHERE position > 20 OR (position > 1 AND total > 33554432)
	  );
	END;
	CREATE TRIGGER IF NOT EXISTS forget_project AFTER DELETE ON projects
	  BEGIN DELETE FROM project_history WHERE id=OLD.id; END;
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
