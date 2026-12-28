//go:build !studio_no_packs

package main

import (
	"database/sql"
	"net/http"
	"os"

	"github.com/elcomware/verso/internal/billing"
	"github.com/elcomware/verso/internal/features"
	"github.com/elcomware/verso/internal/packmedia"
	"github.com/elcomware/verso/internal/plans"
)

const omittedPacks features.Module = 0

func (b release) mountPacks(mux *http.ServeMux, db *sql.DB, dir string, source plans.Source) error {
	if !b.Enabled(features.Packs) {
		return nil
	}
	if b.build.Restricts("packs") {
		media := http.NewServeMux()
		if err := packmedia.Mount(media, db, dir, source); err != nil {
			return err
		}
		guard := func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/api/pack-media/remove" && (source == nil || source(r.Context())["packs"] != 1) {
				http.Error(w, `{"error":"licence"}`, http.StatusForbidden)
				return
			}
			media.ServeHTTP(w, r)
		}
		mux.HandleFunc("/api/pack-media", guard)
		mux.HandleFunc("/api/pack-media/", guard)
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
