package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func reply(w http.ResponseWriter, value any, e error) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if e != nil {
		code := http.StatusInternalServerError
		switch {
		case errors.Is(e, projectsync.ErrAccess):
			code = http.StatusForbidden
		case errors.Is(e, projectsync.ErrQuota):
			code = http.StatusRequestEntityTooLarge
		case errors.Is(e, projectsync.ErrTransfer):
			code = http.StatusServiceUnavailable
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
func Mount(mux *http.ServeMux, service ports.Projects, syncer projectsync.Synchronizer) {
	sync := func(w http.ResponseWriter, r *http.Request, id string) {
		if syncer != nil {
			w.Header().Set("X-Studio-Sync", string(syncer.Sync(r.Context(), id, false)))
		}
	}
	if syncer != nil {
		mountSources(mux, syncer)
		mountHistory(mux, syncer)
		mux.HandleFunc("GET /api/project-sync/{id}", func(w http.ResponseWriter, r *http.Request) {
			info, err := syncer.Info(r.Context(), r.PathValue("id"))
			reply(w, info, err)
		})
		mux.HandleFunc("POST /api/project-sync/{id}", func(w http.ResponseWriter, r *http.Request) {
			var in struct {
				Revision int64 `json:"revision"`
				Enabled  *bool `json:"enabled"`
			}
			d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024))
			d.DisallowUnknownFields()
			media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
			if err != nil || media != "application/json" || d.Decode(&in) != nil || d.Decode(new(any)) != io.EOF || in.Enabled == nil {
				reply(w, nil, project.ErrInvalid)
				return
			}
			info, err := syncer.Set(r.Context(), r.PathValue("id"), in.Revision, *in.Enabled)
			if err == nil {
				w.Header().Set("X-Studio-Sync", string(info.State))
			}
			reply(w, info, err)
		})
		mux.HandleFunc("POST /api/project-sync", func(w http.ResponseWriter, r *http.Request) {
			media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
			d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024))
			d.DisallowUnknownFields()
			var v *struct{}
			if err != nil || media != "application/json" || d.Decode(&v) != nil || v == nil || d.Decode(new(any)) != io.EOF {
				reply(w, nil, project.ErrInvalid)
				return
			}
			state := syncer.Sync(r.Context(), "", true)
			w.Header().Set("X-Studio-Sync", string(state))
			reply(w, map[string]projectsync.Status{"state": state}, nil)
		})
	}
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		reply(w, map[string]string{"version": project.Version}, nil)
	})
	if history, ok := service.(projectsync.History); ok {
		mux.HandleFunc("GET /api/projects/{id}/history", func(w http.ResponseWriter, r *http.Request) {
			items, err := history.Versions(r.Context(), r.PathValue("id"))
			reply(w, items, err)
		})
		mux.HandleFunc("GET /api/projects/{id}/history/{revision}", func(w http.ResponseWriter, r *http.Request) {
			n, err := strconv.ParseInt(r.PathValue("revision"), 10, 64)
			if err != nil || n <= 0 {
				reply(w, nil, project.ErrInvalid)
				return
			}
			doc, err := history.Version(r.Context(), r.PathValue("id"), n)
			reply(w, doc, err)
		})
	}
	mux.HandleFunc("GET /api/projects", func(w http.ResponseWriter, r *http.Request) {
		sync(w, r, "")
		items, e := service.List(r.Context())
		reply(w, items, e)
	})
	mux.HandleFunc("GET /api/projects/{id}", func(w http.ResponseWriter, r *http.Request) {
		item, e := service.Load(r.Context(), r.PathValue("id"))
		if e == nil && syncer != nil {
			if info, err := syncer.Info(r.Context(), item.ID); err == nil {
				w.Header().Set("X-Studio-Sync", string(info.State))
			}
		}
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
		if e == nil {
			sync(w, r, item.ID)
		}
		reply(w, next, e)
	})
	mux.HandleFunc("DELETE /api/projects/{id}", func(w http.ResponseWriter, r *http.Request) {
		rev, _ := strconv.ParseInt(r.Header.Get("If-Match"), 10, 64)
		e := service.Delete(r.Context(), r.PathValue("id"), rev)
		if e != nil {
			reply(w, nil, e)
			return
		}
		sync(w, r, r.PathValue("id"))
		w.WriteHeader(204)
	})
}
