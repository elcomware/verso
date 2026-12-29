package publishing

import (
	"context"
	"net/http"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

type profileStore interface {
	ActiveProfiles(context.Context) ([]core.Target, error)
	AddProfile(context.Context, core.Target) (core.Target, error)
	RemoveProfile(context.Context, string, time.Time) error
	CancelSeries(context.Context, string, string, time.Time) (int64, error)
	Disconnect(context.Context, core.ConnectionKey, time.Time) (int64, error)
}

func registerProfiles(mux *http.ServeMux, q core.Queue) {
	s, ok := q.Store.(profileStore)
	if !ok {
		return
	}
	mux.HandleFunc("POST /api/channels/disconnect", disconnectHandler(s, q))
	mux.HandleFunc("GET /api/channels/profiles", func(w http.ResponseWriter, r *http.Request) {
		targets, err := s.ActiveProfiles(r.Context())
		reply(w, targets, err)
	})
	mux.HandleFunc("POST /api/channels/profiles", func(w http.ResponseWriter, r *http.Request) {
		var v core.Target
		if !jsonBody(w, r, 2048, &v) {
			reply(w, nil, core.ErrTarget)
			return
		}
		saved, err := s.AddProfile(r.Context(), v)
		reply(w, saved, err)
	})
	mux.HandleFunc("DELETE /api/channels/profiles/{id}", func(w http.ResponseWriter, r *http.Request) {
		err := s.RemoveProfile(r.Context(), r.PathValue("id"), q.Now())
		reply(w, map[string]string{"status": "removed"}, err)
	})
	mux.HandleFunc("POST /api/deliveries/{id}/cancel-series", func(w http.ResponseWriter, r *http.Request) {
		var req struct{ SeriesID string }
		if !jsonBody(w, r, 1024, &req) || req.SeriesID == "" {
			reply(w, nil, core.ErrSeries)
			return
		}
		n, err := s.CancelSeries(r.Context(), r.PathValue("id"), req.SeriesID, q.Now())
		reply(w, map[string]any{"cancelled": n, "seriesId": req.SeriesID}, err)
	})
}
