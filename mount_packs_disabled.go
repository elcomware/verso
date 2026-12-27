//go:build studio_no_packs

package main

import (
	"database/sql"
	"net/http"

	"github.com/elcomware/social-studio/internal/features"
	"github.com/elcomware/social-studio/internal/plans"
)

const omittedPacks = features.Packs

func (release) mountPacks(*http.ServeMux, *sql.DB, string, plans.Source) error { return nil }
func (release) mountCatalog(*http.ServeMux) error                              { return nil }
