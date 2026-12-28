// Package seeds initialises the two persistent identities used by an isolated
// PostgreSQL rehearsal. Ordinary SQLite profiles do not need seed rows.
package seeds

import (
	"context"
	"crypto/rand"
	"database/sql"
)

// StageIdentity preserves the original cluster ID even on a concurrent start.
func StageIdentity(ctx context.Context, db *sql.DB) (string, error) {
	if _, err := db.ExecContext(ctx, `INSERT INTO studio_stage_identity(slot,id)
		VALUES(1,$1) ON CONFLICT(slot) DO NOTHING`, rand.Text()); err != nil {
		return "", err
	}
	var identity string
	err := db.QueryRowContext(ctx, "SELECT id FROM studio_stage_identity WHERE slot=1").Scan(&identity)
	return identity, err
}

// StageWorkspace binds a queue once. A different database cannot take it over.
func StageWorkspace(db *sql.DB, identity string) (string, error) {
	if _, err := db.Exec(`INSERT OR IGNORE INTO stage_binding(slot,cluster,workspace)
		VALUES(1,?,?)`, identity, rand.Text()); err != nil {
		return "", err
	}
	var key string
	err := db.QueryRow("SELECT workspace FROM stage_binding WHERE slot=1 AND cluster=?", identity).Scan(&key)
	return key, err
}
