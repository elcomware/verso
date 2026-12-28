package database

import (
	"database/sql"

	"github.com/elcomware/verso/internal/infrastructure/database/postgres"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
	"github.com/elcomware/verso/internal/ports"
	"github.com/elcomware/verso/internal/ports/hosting"
)

// Local state and queues always stay on this device, even for staging.
func OpenWorkspace(path string) (hosting.Workspace, error) {
	store, err := sqlite.Open(path)
	if err != nil {
		return hosting.Workspace{}, err
	}
	return hosting.Workspace{DB: store.DB, Projects: store}, nil
}

func (Server) StageProjects(pool *sql.DB, key string) (ports.ProjectStore, error) {
	return postgres.New(pool, key)
}
