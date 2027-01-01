// Package draftset exposes reviewed local creation only. The workspace
// bridge authorizes projects.write and, for mixed sets, articles.write.
package draftset

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"time"
	"unicode/utf8"

	core "github.com/elcomware/verso/internal/domain/draftset"
	"github.com/elcomware/verso/internal/domain/plans"
	db "github.com/elcomware/verso/internal/infrastructure/database/draftset"
)

func reply(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
func failure(w http.ResponseWriter, e error) {
	status, msg := 500, "Draft set unavailable"
	switch {
	case errors.Is(e, core.ErrInvalid):
		status, msg = 400, "Check the reviewed draft set"
	case errors.Is(e, core.ErrConflict):
		status, msg = 409, "Draft set or source revision already exists"
	case errors.Is(e, core.ErrAccess):
		status, msg = 403, "Draft set format or allowance unavailable"
	case errors.Is(e, core.ErrMissing):
		status, msg = 404, "Draft set unavailable"
	}
	reply(w, status, map[string]string{"error": msg})
}
func Mount(mux *http.ServeMux, database *sql.DB, rules plans.Source, articles, video bool) error {
	store, e := db.Open(database, time.Now, rules, articles, video)
	if e != nil {
		return e
	}
	commit := func(mixed bool) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			kind, _, e := mime.ParseMediaType(r.Header.Get("Content-Type"))
			if e != nil || kind != "application/json" {
				failure(w, core.ErrInvalid)
				return
			}
			raw, e := io.ReadAll(http.MaxBytesReader(w, r.Body, core.MaxBytes))
			if e != nil || !utf8.Valid(raw) {
				failure(w, core.ErrInvalid)
				return
			}
			var req core.Request
			dec := json.NewDecoder(bytes.NewReader(raw))
			dec.DisallowUnknownFields()
			if dec.Decode(&req) != nil || dec.Decode(new(any)) != io.EOF {
				failure(w, core.ErrInvalid)
				return
			}
			v, e := store.Commit(r.Context(), req, mixed)
			if e != nil {
				failure(w, e)
				return
			}
			reply(w, 201, v)
		}
	}
	mux.HandleFunc("POST /api/draft-sets", commit(false))
	mux.HandleFunc("POST /api/draft-sets/mixed", commit(true))
	list := func(w http.ResponseWriter, r *http.Request) {
		v, e := store.List(r.Context(), r.PathValue("cursor"))
		if e != nil {
			failure(w, e)
			return
		}
		reply(w, 200, v)
	}
	mux.HandleFunc("GET /api/draft-sets", list)
	mux.HandleFunc("GET /api/draft-sets/after/{cursor}", list)
	mux.HandleFunc("GET /api/draft-sets/manifest/{id}", func(w http.ResponseWriter, r *http.Request) {
		v, e := store.Manifest(r.Context(), r.PathValue("id"))
		if e != nil {
			failure(w, e)
			return
		}
		reply(w, 200, v)
	})
	source := func(w http.ResponseWriter, r *http.Request) {
		var rev int64
		if value := r.PathValue("revision"); value != "" {
			n, e := strconv.ParseInt(value, 10, 64)
			if e != nil || n < 1 || strconv.FormatInt(n, 10) != value {
				failure(w, core.ErrInvalid)
				return
			}
			rev = n
		}
		v, e := store.BySource(r.Context(), r.PathValue("sourceId"), rev)
		if rev == 0 && errors.Is(e, db.ErrNoCommittedSource) {
			w.Header().Set("Cache-Control", "no-store")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if e != nil {
			failure(w, e)
			return
		}
		reply(w, 200, v)
	}
	mux.HandleFunc("GET /api/draft-sets/source/{sourceId}", source)
	mux.HandleFunc("GET /api/draft-sets/source/{sourceId}/revision/{revision}", source)
	mux.HandleFunc("GET /api/draft-sets/{id}", func(w http.ResponseWriter, r *http.Request) {
		v, e := store.Get(r.Context(), r.PathValue("id"))
		if e != nil {
			failure(w, e)
			return
		}
		reply(w, 200, v)
	})
	return nil
}
