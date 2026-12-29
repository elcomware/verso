package hosting

import (
	"context"
	"database/sql"
	"errors"

	"github.com/elcomware/verso/internal/ports"
)

var (
	ErrStageConfig = errors.New("invalid project store configuration: use SQLite or a separate local PostgreSQL staging profile")
	ErrStageOpen   = errors.New("PostgreSQL staging unavailable: check server build, local socket, peer access and paired profile")
)

// StorageOptions carries decisions owned by the host, without importing account,
// payment or HTTP adapters into the database layer.
type StorageOptions struct {
	Directory         string
	AllowPreview      bool
	BillingConfigured bool
	AccountURL        string
}

// ServerStorage chooses the project repository for the loopback host.
// A nil pool uses each device workspace's local store. A non-nil pool
// belongs to the host and must outlive each paired local workspace.
type ServerStorage interface {
	DefaultStore() string
	OpenServer(string, StorageOptions) (*sql.DB, error)
	StageIdentity(context.Context, *sql.DB) (string, error)
	StageWorkspace(*sql.DB, string) (string, error)
	StageProjects(*sql.DB, string) (ports.ProjectStore, error)
}
