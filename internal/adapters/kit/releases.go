package kit

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"unicode/utf8"
)

// MountReleases belongs only behind the signed-in workspace guard. Keep
// approval separate from the replaceable personal library, imported kits,
// permission notes and project snapshots. Only the server allocates versions.
func MountReleases(mux *http.ServeMux, db *sql.DB) error {
	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS studio_kit_releases (
        version INTEGER PRIMARY KEY, name TEXT NOT NULL, document BLOB NOT NULL)`); err != nil {
		return err
	}
	const endpoint = "/api/kit-releases"
	const readError = "Could not load approved kit versions."
	type summary struct {
		Version int64  `json:"version"`
		Name    string `json:"name"`
	}
	mux.HandleFunc("GET "+endpoint, func(w http.ResponseWriter, r *http.Request) {
		// Load a single logo only once a version is selected.
		rows, err := db.QueryContext(r.Context(), "SELECT version,name FROM studio_kit_releases ORDER BY version DESC")
		if err != nil {
			fail(w, 500, readError)
			return
		}
		defer rows.Close()
		list := []summary{}
		for rows.Next() {
			var item summary
			if rows.Scan(&item.Version, &item.Name) != nil {
				fail(w, 500, readError)
				return
			}
			list = append(list, item)
		}
		if rows.Err() != nil {
			fail(w, 500, readError)
			return
		}
		data, _ := json.Marshal(list)
		write(w, 200, data)
	})
	mux.HandleFunc("GET "+endpoint+"/{version}", func(w http.ResponseWriter, r *http.Request) {
		raw := r.PathValue("version")
		version, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || version <= 0 || strconv.FormatInt(version, 10) != raw {
			fail(w, 400, "Choose a kit version.")
			return
		}
		var data []byte
		err = db.QueryRowContext(r.Context(), "SELECT document FROM studio_kit_releases WHERE version=?", version).Scan(&data)
		if errors.Is(err, sql.ErrNoRows) {
			fail(w, 404, "Unknown kit version.")
			return
		}
		if err != nil || !json.Valid(data) {
			fail(w, 500, readError)
			return
		}
		write(w, 200, data)
	})
	mux.HandleFunc("POST "+endpoint, func(w http.ResponseWriter, r *http.Request) {
		kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if kind != "application/json" {
			fail(w, 415, "Send a JSON kit.")
			return
		}
		var input struct {
			Base  *int64          `json:"base"`
			Brand json.RawMessage `json:"brand"`
		}
		raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 700000))
		if err != nil {
			fail(w, 413, "Use a kit smaller than 700 kB.")
			return
		}
		if !utf8.Valid(raw) || !decode(raw, &input) || input.Base == nil || *input.Base < 0 {
			fail(w, 400, "Provide a kit and its current version.")
			return
		}
		b, err := parseBrand(input.Brand)
		if err != nil || len(*b.Logo) > 600000 {
			fail(w, 400, errBrand.Error())
			return
		}
		data, _ := json.Marshal(b)
		// Compare and append in one SQLite statement. A stale approver, a
		// double tap and concurrent tabs cannot replace or skip a version.
		var next int64
		err = db.QueryRowContext(r.Context(), `INSERT INTO studio_kit_releases(version,name,document)
            SELECT ?1 + 1, ?2, ?3
            WHERE ?1 = COALESCE((SELECT MAX(version) FROM studio_kit_releases),0)
            AND NOT EXISTS(SELECT 1 FROM studio_kit_releases WHERE version=?1 AND document=?3)
            RETURNING version`, *input.Base, b.Name, data).Scan(&next)
		if errors.Is(err, sql.ErrNoRows) {
			fail(w, 409, "Review the latest kit before approving a different version.")
			return
		}
		if err != nil {
			fail(w, 500, "Could not save this version.")
			return
		}
		response, _ := json.Marshal(summary{next, b.Name})
		write(w, 201, response)
	})
	return nil
}
