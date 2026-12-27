//go:build studio_no_planner

package main

import (
	"context"
	"database/sql"
	"net/http"

	"github.com/elcomware/verso/internal/features"
	"github.com/elcomware/verso/internal/plans"
)

const omittedPlanner = features.Planner

func (release) mountPlanner(*http.ServeMux, *sql.DB, func(context.Context) bool, bool, plans.Source) (func(), error) {
	return func() {}, nil
}
