//go:build studio_no_planner

package host

import (
	"context"
	"database/sql"
	"net/http"

	"github.com/elcomware/verso/internal/domain/plans"
	features "github.com/elcomware/verso/internal/infrastructure/release"
)

const omittedPlanner = features.Planner

func (release) mountPlanner(*http.ServeMux, *sql.DB, func(context.Context) bool, bool, plans.Source) (func(), error) {
	return func() {}, nil
}
