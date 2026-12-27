//go:build !studio_no_planner

package main

import (
	"context"
	"database/sql"
	"net/http"

	"github.com/elcomware/social-studio/internal/features"
	"github.com/elcomware/social-studio/internal/plans"
	"github.com/elcomware/social-studio/internal/publishing"
)

const omittedPlanner features.Module = 0

func (b release) mountPlanner(mux *http.ServeMux, db *sql.DB, access func(context.Context) bool, connected bool, source plans.Source) (func(), error) {
	if !b.Enabled(features.Planner) {
		return func() {}, nil
	}
	return publishing.MountPolicy(mux, db, access, connected, source)
}
