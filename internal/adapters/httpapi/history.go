package httpapi

import (
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"strconv"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func mountHistory(mux *http.ServeMux, s projectsync.Synchronizer) {
	mux.HandleFunc("GET /api/project-sync/{id}/versions", func(w http.ResponseWriter, r *http.Request) {
		review, err := s.Review(r.Context(), r.PathValue("id"))
		reply(w, review, err)
	})
	mux.HandleFunc("GET /api/project-sync/{id}/versions/{revision}", func(w http.ResponseWriter, r *http.Request) {
		n, err := strconv.ParseInt(r.PathValue("revision"), 10, 64)
		if err != nil || n < 1 {
			reply(w, nil, project.ErrInvalid)
			return
		}
		doc, err := s.Preview(r.Context(), r.PathValue("id"), n)
		reply(w, doc, err)
	})
	mux.HandleFunc("POST /api/project-sync/{id}/resolve", func(w http.ResponseWriter, r *http.Request) {
		var input projectsync.Decision
		d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024))
		d.DisallowUnknownFields()
		media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || media != "application/json" || d.Decode(&input) != nil || d.Decode(new(any)) != io.EOF {
			reply(w, nil, project.ErrInvalid)
			return
		}
		doc, err := s.Resolve(r.Context(), r.PathValue("id"), input)
		if err == nil {
			w.Header().Set("X-Studio-Sync", "synced")
		}
		reply(w, doc, err)
	})
}
