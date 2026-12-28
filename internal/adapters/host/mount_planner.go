//go:build !studio_no_planner

package host

import (
	"context"
	"database/sql"
	"net/http"

	"github.com/elcomware/verso/internal/adapters/publishing"
	"github.com/elcomware/verso/internal/domain/plans"
	features "github.com/elcomware/verso/internal/infrastructure/release"
)

const omittedPlanner features.Module = 0

func (b release) mountPlanner(mux *http.ServeMux, db *sql.DB, access func(context.Context) bool, connected bool, source plans.Source) (func(), error) {
	if !b.Enabled(features.Planner) {
		return func() {}, nil
	}
	return publishing.MountPolicy(mux, db, access, connected, source)
}
