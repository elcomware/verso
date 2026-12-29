package database

import (
	"context"
	"database/sql"

	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	"github.com/elcomware/verso/internal/infrastructure/database/postgres"
	"github.com/elcomware/verso/internal/infrastructure/database/seeds"
	"github.com/elcomware/verso/internal/ports/hosting"
)

// StageIdentity prepares the project store and identifies the cluster before
// any local workspace is opened. The caller retains ownership of the pool.
func (Server) StageIdentity(ctx context.Context, db *sql.DB) (string, error) {
	if err := postgres.Init(ctx, db); err != nil {
		return "", hosting.ErrStageOpen
	}
	if err := migrations.PostgresIdentity(ctx, db); err != nil {
		return "", hosting.ErrStageOpen
	}
	identity, err := seeds.StageIdentity(ctx, db)
	if err != nil || identity == "" {
		return "", hosting.ErrStageOpen
	}
	return identity, nil
}

// StageWorkspace returns the key assigned to this local SQLite queue. Pairing
// survives restarts and a restored database, but fails for another cluster.
func (Server) StageWorkspace(db *sql.DB, identity string) (string, error) {
	if identity == "" {
		return "", hosting.ErrStageOpen
	}
	if err := migrations.SQLiteBinding(db); err != nil {
		return "", hosting.ErrStageOpen
	}
	key, err := seeds.StageWorkspace(db, identity)
	if err != nil || key == "" {
		return "", hosting.ErrStageOpen
	}
	return key, nil
}
