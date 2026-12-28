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
