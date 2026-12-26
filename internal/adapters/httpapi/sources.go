package httpapi

import (
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"strconv"

	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
)

func mountSources(mux *http.ServeMux, s *projectsync.Service) {
	mux.HandleFunc("/api/project-sources/{id}/{slot}/{index}", func(w http.ResponseWriter, r *http.Request) {
		index, err := strconv.Atoi(r.PathValue("index"))
		if err != nil || r.URL.RawQuery != "" || r.Method != "GET" && r.Method != "PUT" {
			reply(w, nil, project.ErrInvalid)
			return
		}
		var in *projectsync.Piece
		if r.Method == "PUT" {
			media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
			d := json.NewDecoder(http.MaxBytesReader(w, r.Body, projectsync.MaxEnvelope))
			d.DisallowUnknownFields()
			in = &projectsync.Piece{}
			if media != "application/json" || d.Decode(in) != nil || d.Decode(new(any)) != io.EOF {
				reply(w, nil, project.ErrInvalid)
				return
			}
		}
		out, err := s.Source(r.Context(), r.PathValue("id"), r.PathValue("slot"), index, in)
		reply(w, out, err)
	})
}
