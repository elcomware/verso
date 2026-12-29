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

func mountSources(mux *http.ServeMux, s projectsync.Synchronizer) {
	mux.HandleFunc("/api/project-sources/{id}/{slot}/{index}", func(w http.ResponseWriter, r *http.Request) {
		slot := r.PathValue("slot")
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
			if media != "application/json" || d.Decode(in.Wire(slot)) != nil || d.Decode(new(any)) != io.EOF {
				reply(w, nil, project.ErrInvalid)
				return
			}
		}
		out, err := s.Source(r.Context(), r.PathValue("id"), slot, index, in)
		reply(w, out.Wire(slot), err)
	})
}
