package httpapi

import (
	"encoding/json"
	"errors"
	"github.com/elcomware/social-studio/internal/application"
	"github.com/elcomware/social-studio/internal/project"
	"io"
	"net/http"
	"strconv"
)

func reply(w http.ResponseWriter, value any, e error) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if e != nil {
		code := http.StatusInternalServerError
		switch {
		case errors.Is(e, project.ErrMissing):
			code = 404
		case errors.Is(e, project.ErrInvalid):
			code = 400
		case errors.Is(e, project.ErrConflict):
			code = 409
		default:
			e = errors.New("could not access local storage")
		}
		w.WriteHeader(code)
		value = map[string]string{"error": e.Error()}
	}
	json.NewEncoder(w).Encode(value)
}
func Mount(mux *http.ServeMux, service application.Projects) {
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		reply(w, map[string]string{"version": project.Version}, nil)
	})
	mux.HandleFunc("GET /api/projects", func(w http.ResponseWriter, r *http.Request) {
		items, e := service.List(r.Context())
		reply(w, items, e)
	})
	mux.HandleFunc("GET /api/projects/{id}", func(w http.ResponseWriter, r *http.Request) {
		item, e := service.Load(r.Context(), r.PathValue("id"))
		reply(w, item, e)
	})
	mux.HandleFunc("PUT /api/projects/{id}", func(w http.ResponseWriter, r *http.Request) {
		var item project.Project
		d := json.NewDecoder(http.MaxBytesReader(w, r.Body, project.MaxBytes))
		d.DisallowUnknownFields()
		if d.Decode(&item) != nil || d.Decode(new(any)) != io.EOF || r.PathValue("id") != item.ID {
			reply(w, nil, project.ErrInvalid)
			return
		}
		next, e := service.Save(r.Context(), item)
		reply(w, next, e)
	})
	mux.HandleFunc("DELETE /api/projects/{id}", func(w http.ResponseWriter, r *http.Request) {
		rev, _ := strconv.ParseInt(r.Header.Get("If-Match"), 10, 64)
		e := service.Delete(r.Context(), r.PathValue("id"), rev)
		if e != nil {
			reply(w, nil, e)
			return
		}
		w.WriteHeader(204)
	})
}
