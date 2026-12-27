//go:build !studio_no_packs

package main

import (
	"database/sql"
	"net/http"
	"os"

	"github.com/elcomware/social-studio/internal/billing"
	"github.com/elcomware/social-studio/internal/features"
	"github.com/elcomware/social-studio/internal/packmedia"
	"github.com/elcomware/social-studio/internal/plans"
)

const omittedPacks features.Module = 0

func (b release) mountPacks(mux *http.ServeMux, db *sql.DB, dir string, source plans.Source) error {
	if !b.Enabled(features.Packs) {
		return nil
	}
	return packmedia.Mount(mux, db, dir, source)
}

func (b release) mountCatalog(mux *http.ServeMux) error {
	if !b.Enabled(features.Packs) {
		return nil
	}
	var offers string
	if b.Enabled(features.Plans) && !allowPreview && !mobile && os.Getenv("STUDIO_FREEMIUS_SANDBOX") == "false" {
		offers = os.Getenv("STUDIO_FREEMIUS_PACKS")
	}
	return billing.MountCatalog(mux, offers, deviceName)
}
