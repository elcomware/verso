// Package database selects the loopback server's project storage. Native hosts
// continue to open the SQLite adapter directly and never read server settings.
package database

import (
	"database/sql"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/elcomware/verso/internal/ports/hosting"
)

const (
	SQLite   = "sqlite"
	Postgres = "postgres"
)

var (
	socketPath   = regexp.MustCompile(`^/[A-Za-z0-9_./-]+$`)
	databaseName = regexp.MustCompile(`^[a-z][a-z0-9_]{0,62}$`)
)

// Server implements the loopback storage policy.
type Server struct{}

// DefaultStore is the flag default. Validate after parsing so an explicit flag
// takes precedence. An explicitly empty environment value must fail closed.
func (Server) DefaultStore() string {
	if store, set := os.LookupEnv("STUDIO_PROJECT_STORE"); set {
		return store
	}
	return SQLite
}

// OpenServer returns a caller-owned staging pool or nil for the regular SQLite
// host, which opens one database per workspace. Never retry a failed selection
// against another store. Only the optional integration build registers lib/pq.
func (Server) OpenServer(store string, cfg hosting.StorageOptions) (*sql.DB, error) {
	dsn, err := stageDSN(store, cfg)
	if err != nil || dsn == "" {
		return nil, err
	}
	db, err := sql.Open(Postgres, dsn)
	if err != nil {
		return nil, hosting.ErrStageOpen
	}
	db.SetMaxOpenConns(2)
	db.SetMaxIdleConns(1)
	return db, nil
}

// The isolated rehearsal permits one local Unix socket using peer auth.
// Reject inherited lib/pq defaults and unknown project database controls.
func stageDSN(store string, cfg hosting.StorageOptions) (string, error) {
	socket, hasSocket := os.LookupEnv("STUDIO_PROJECT_PG_SOCKET")
	dbName, hasDB := os.LookupEnv("STUDIO_PROJECT_PG_DATABASE")
	for _, entry := range os.Environ() {
		name, _, _ := strings.Cut(entry, "=")
		if strings.HasPrefix(name, "STUDIO_PROJECT_PG_") && name != "STUDIO_PROJECT_PG_SOCKET" && name != "STUDIO_PROJECT_PG_DATABASE" {
			return "", hosting.ErrStageConfig
		}
		if store == Postgres && strings.HasPrefix(name, "PG") {
			return "", hosting.ErrStageConfig
		}
	}
	if store == SQLite && !hasSocket && !hasDB {
		return "", nil
	}
	if store != Postgres || !cfg.AllowPreview || cfg.Directory == "" || cfg.BillingConfigured || cfg.AccountURL != "" ||
		!socketPath.MatchString(socket) || filepath.Clean(socket) != socket || !databaseName.MatchString(dbName) ||
		os.Getenv("STUDIO_ACCOUNT_URL") != "" || os.Getenv("STUDIO_PUBLISHER_ACCOUNT_ID") != "" || os.Getenv("STUDIO_PACK_DIRECTORY") != "" {
		return "", hosting.ErrStageConfig
	}
	return "host=" + socket + " port=5432 dbname=" + dbName + " sslmode=disable connect_timeout=4", nil
}
