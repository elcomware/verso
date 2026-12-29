//go:build !studio_no_packs

package host

import (
	"database/sql"
	"net/http"

	"github.com/elcomware/verso/internal/adapters/packmedia"
	"github.com/elcomware/verso/internal/domain/plans"
	features "github.com/elcomware/verso/internal/infrastructure/release"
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
	return b.Payments.Catalogue(mux, b.Enabled(features.Plans) && !allowPreview && !mobile, deviceName)
}
