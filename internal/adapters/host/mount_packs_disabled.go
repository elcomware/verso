//go:build studio_no_packs

package host

import (
	"database/sql"
	"net/http"

	"github.com/elcomware/verso/internal/domain/plans"
	features "github.com/elcomware/verso/internal/infrastructure/release"
)

const omittedPacks = features.Packs

func (release) mountPacks(*http.ServeMux, *sql.DB, string, plans.Source) error { return nil }
func (release) mountCatalog(*http.ServeMux) error                              { return nil }
