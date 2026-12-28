// Package hosting describes the outer process boundary. SQL and HTTP belong
// here, outside the project and rendering use cases.
package hosting

import (
	"context"
	"database/sql"
	"io/fs"
	"net/http"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

type Payments interface {
	Configured() bool
	Mount(*http.ServeMux, *sql.DB, bool) (func(context.Context) plans.Tier, error)
	Catalogue(*http.ServeMux, bool, string) error
}

type LocalStore interface {
	ports.ProjectStore
	projectsync.Local
}

// A workspace owns both handles. Projects is also the local side of sync.
type Workspace struct {
	DB       *sql.DB
	Projects LocalStore
}

type Services struct {
	Storage       ServerStorage
	Assets        fs.ReadFileFS
	AccountURL    string
	Payments      Payments
	OpenJournal   func(dir string, native bool) (Journal, error)
	OpenWorkspace func(path string) (Workspace, error)
}

type Start func(Services) error
