// Package campaign exposes locally scoped controlled-content source revisions.
// The account bridge gates permissions and selects the workspace database.
package campaign

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"

	core "github.com/elcomware/verso/internal/domain/campaign"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/domain/project"
	db "github.com/elcomware/verso/internal/infrastructure/database/campaign"
)

func reply(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
func failure(w http.ResponseWriter, e error) {
	status, text := 500, "Campaign unavailable"
	switch {
	case errors.Is(e, core.ErrInvalid):
		status, text = 400, "Invalid campaign or target"
	case errors.Is(e, db.ErrApplyAccess):
		status, text = 403, "Draft correction unavailable for this plan"
	case errors.Is(e, project.ErrInvalid):
		status, text = 400, "Native correction is invalid"
	case errors.Is(e, core.ErrConflict), errors.Is(e, project.ErrConflict):
		status, text = 409, "Review the changed revision"
	case errors.Is(e, db.ErrMissing):
		status, text = 404, "Campaign or target unavailable"
	}
	reply(w, status, map[string]string{"error": text})
}
func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	kind, _, e := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if e != nil || kind != "application/json" {
		return false
	}
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<20))
	d.DisallowUnknownFields()
	return d.Decode(v) == nil && d.Decode(new(any)) == io.EOF
}
func Mount(mux *http.ServeMux, database *sql.DB, owner bool) error {
	return MountScoped(mux, database, owner, false, true)
}
func MountScoped(mux *http.ServeMux, database *sql.DB, owner, articles, video bool) error {
	return MountScopedWithApply(mux, database, owner, articles, video, nil)
}
func MountScopedWithApply(mux *http.ServeMux, database *sql.DB, owner, articles, video bool, rules plans.Source) error {
	repo, e := db.OpenScoped(database, owner, articles, video)
	if e != nil {
		return e
	}
	mux.HandleFunc("POST /api/campaigns", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Source           core.Snapshot `json:"source"`
			Targets          []db.Target   `json:"targets"`
			OriginDraftSetID string        `json:"originDraftSetId,omitempty"`
		}
		if !decode(w, r, &in) {
			failure(w, core.ErrInvalid)
			return
		}
		v, e := repo.CreateWithOrigin(r.Context(), in.Source, in.Targets, in.OriginDraftSetID)
		if e != nil {
			failure(w, e)
			return
		}
		reply(w, 201, v)
	})
	list := func(w http.ResponseWriter, r *http.Request) {
		v, e := repo.List(r.Context(), r.PathValue("projectId"), r.PathValue("cursor"))
		if e != nil {
			failure(w, e)
			return
		}
		reply(w, 200, v)
	}
	mux.HandleFunc("GET /api/campaigns/project/{projectId}", list)
	mux.HandleFunc("GET /api/campaigns/project/{projectId}/after/{cursor}", list)
	documentList := func(w http.ResponseWriter, r *http.Request) {
		v, e := repo.ListDocument(r.Context(), r.PathValue("id"), r.PathValue("cursor"))
		if e != nil {
			failure(w, e)
			return
		}
		reply(w, 200, v)
	}
	mux.HandleFunc("GET /api/campaigns/document/{id}", documentList)
	mux.HandleFunc("GET /api/campaigns/document/{id}/after/{cursor}", documentList)
	origin := func(document bool) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			v, e := repo.OriginForTarget(r.Context(), r.PathValue("id"), document)
			if e != nil {
				failure(w, e)
				return
			}
			reply(w, 200, v)
		}
	}
	mux.HandleFunc("GET /api/campaigns/project/{id}/origin", origin(false))
	mux.HandleFunc("GET /api/campaigns/document/{id}/origin", origin(true))

	mux.HandleFunc("GET /api/campaigns/{id}", func(w http.ResponseWriter, r *http.Request) {
		var v db.Record
		var e error
		if rules != nil {
			v, e = repo.GetWithActions(r.Context(), r.PathValue("id"), rules(r.Context()))
		} else {
			v, e = repo.Get(r.Context(), r.PathValue("id"))
		}
		if e != nil {
			failure(w, e)
			return
		}
		reply(w, 200, v)
	})
	mux.HandleFunc("POST /api/campaigns/{id}/correct", func(w http.ResponseWriter, r *http.Request) {
		var source core.Snapshot
		if !decode(w, r, &source) || source.ID != r.PathValue("id") {
			failure(w, core.ErrInvalid)
			return
		}
		v, e := repo.Correct(r.Context(), source)
		if e != nil {
			failure(w, e)
			return
		}
		reply(w, 201, v)
	})
	if rules != nil {
		mux.HandleFunc("POST /api/campaigns/{id}/undo-application", func(w http.ResponseWriter, r *http.Request) {
			var in db.UndoRequest
			if !decode(w, r, &in) {
				failure(w, core.ErrInvalid)
				return
			}
			receipt, e := repo.Undo(r.Context(), r.PathValue("id"), in, rules(r.Context()))
			if e != nil {
				failure(w, e)
				return
			}
			reply(w, 201, receipt)
		})
		mux.HandleFunc("POST /api/campaigns/{id}/apply", func(w http.ResponseWriter, r *http.Request) {
			var in db.ApplyRequest
			if !decode(w, r, &in) {
				failure(w, core.ErrInvalid)
				return
			}
			policy := rules(r.Context()) // the existing policy can read the same SQLite connection
			receipt, e := repo.Apply(r.Context(), r.PathValue("id"), in, policy)
			if e != nil {
				failure(w, e)
				return
			}
			reply(w, 201, receipt)
		})
	}
	return nil
}
