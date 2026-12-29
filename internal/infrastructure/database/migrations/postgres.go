package migrations

import (
	"context"
	"database/sql"
)

func PostgresProjects(ctx context.Context, db *sql.DB) error {
	_, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS studio_projects (
		workspace TEXT NOT NULL,
		id TEXT NOT NULL,
		name TEXT NOT NULL,
		revision BIGINT NOT NULL CHECK(revision>0),
		updated BIGINT NOT NULL,
		document BYTEA NOT NULL,
		PRIMARY KEY(workspace,id)
	);
	CREATE TABLE IF NOT EXISTS studio_project_library (
		workspace TEXT NOT NULL,
		id TEXT NOT NULL,
		revision BIGINT NOT NULL,
		format TEXT NOT NULL,
		content_type TEXT NOT NULL,
		PRIMARY KEY(workspace,id),
		FOREIGN KEY(workspace,id) REFERENCES studio_projects(workspace,id) ON DELETE CASCADE
	)`)
	return err
}

// PostgresIdentity persists with the project database across dump and restore.
func PostgresIdentity(ctx context.Context, db *sql.DB) error {
	_, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS studio_stage_identity (
		slot INTEGER PRIMARY KEY CHECK(slot=1),
		id TEXT NOT NULL
	)`)
	return err
}
