package kit

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"sync"
)

// Mount shares the caller's SQLite connection and exposes one local library.
// A single upsert replaces the entire document only after all images pass.
func Mount(mux *http.ServeMux, db *sql.DB) error {
	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS studio_kits (
		id INTEGER PRIMARY KEY CHECK (id=1), document BLOB NOT NULL)`); err != nil {
		return err
	}
	var saving sync.Mutex
	mux.HandleFunc("GET /api/kits", func(w http.ResponseWriter, r *http.Request) {
		var data []byte
		err := db.QueryRowContext(r.Context(), "SELECT document FROM studio_kits WHERE id=1").Scan(&data)
		if errors.Is(err, sql.ErrNoRows) {
			data = []byte(`{"brand":null,"packs":[]}`)
		} else if err != nil || len(data) > maxBytes || !json.Valid(data) {
			fail(w, http.StatusInternalServerError, "Could not read the local brand library.")
			return
		}
		write(w, http.StatusOK, data)
	})
	store := func(w http.ResponseWriter, r *http.Request) {
		kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if kind != "application/json" {
			fail(w, http.StatusUnsupportedMediaType, "Send a JSON library.")
			return
		}
		// Serialize large replacements to bound concurrent image allocations.
		saving.Lock()
		defer saving.Unlock()
		raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBytes))
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			fail(w, http.StatusRequestEntityTooLarge, errSize.Error())
			return
		}
		if err != nil {
			fail(w, http.StatusBadRequest, errFormat.Error())
			return
		}
		data, err := validate(raw)
		if err != nil {
			code := http.StatusBadRequest
			if errors.Is(err, errSize) {
				code = http.StatusRequestEntityTooLarge
			}
			fail(w, code, err.Error())
			return
		}
		if r.Method == http.MethodPost {
			// Validate imported bytes before the browser decodes preview images.
			write(w, http.StatusOK, data)
			return
		}
		_, err = db.ExecContext(r.Context(), `INSERT INTO studio_kits (id,document) VALUES(1,?)
			ON CONFLICT(id) DO UPDATE SET document=excluded.document`, data)
		if err != nil {
			fail(w, http.StatusInternalServerError, "Could not save the local brand library.")
			return
		}
		write(w, http.StatusOK, data)
	}
	mux.HandleFunc("POST /api/kits", store)
	mux.HandleFunc("PUT /api/kits", store)
	return nil
}

func write(w http.ResponseWriter, code int, data []byte) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_, _ = w.Write(data)
}

func fail(w http.ResponseWriter, code int, message string) {
	data, _ := json.Marshal(map[string]string{"error": message})
	write(w, code, data)
}
