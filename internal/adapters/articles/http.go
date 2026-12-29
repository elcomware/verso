// Package articles exposes the editorial HTTP API and local SQLite handoff.
package articles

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

	usecase "github.com/elcomware/verso/internal/application/editorial"
	"github.com/elcomware/verso/internal/domain/articles"
	"github.com/elcomware/verso/internal/domain/plans"
	sqlite "github.com/elcomware/verso/internal/infrastructure/database/editorial"
	"github.com/elcomware/verso/internal/ports/editorial"
)

type problem struct {
	status  int
	Code    string `json:"code"`
	Message string `json:"error"`
}

func (p *problem) Error() string { return p.Message }

var (
	invalid       = &problem{400, "invalid", "Check the article fields, length and file size."}
	contentError  = &problem{400, "content", "Check the headline, slug, excerpt, links, media descriptions, formatting and content blocks."}
	scheduleError = &problem{400, "schedule", "Check the publication time and time zone. Only due articles can be marked as published."}
	siteError     = &problem{400, "site", "Enter a public HTTPS site address without a login, parameters or fragment."}
	approvalError = &problem{400, "approval", "Provide the name of the person approving the article."}
	receiptError  = &problem{400, "receipt", "Provide an HTTPS link on the article website or leave the link empty."}
	editorDenied  = &problem{403, "editor_access", "This plan does not include this writing format."}
	access        = &problem{403, "access", "Check manual scheduling and queue capacity for this plan."}
	missing       = &problem{404, "missing", "Article not found."}
	conflict      = &problem{409, "conflict", "The article or its status changed. Reload before continuing."}
	imageURLError = &problem{409, "image_url", "Assign a public HTTPS address to each local image before previewing a CMS request."}
	previewError  = &problem{409, "preview", "Choose the approved CMS and leave at least two minutes before publication."}
	storage       = &problem{500, "storage", "The local article store is unavailable."}
)

// Domain failures retain their existing HTTP codes and messages. Unrecognised
// persistence failures stay private.
func responseProblem(err error) *problem {
	var p *problem
	if errors.As(err, &p) {
		return p
	}
	switch {
	case errors.Is(err, editorial.ErrMissing):
		return missing
	case errors.Is(err, usecase.ErrQueueDenied):
		return access
	case errors.Is(err, usecase.ErrEditorDenied):
		return editorDenied
	case errors.Is(err, articles.ErrInvalid):
		return invalid
	case errors.Is(err, articles.ErrContent):
		return contentError
	case errors.Is(err, articles.ErrSite):
		return siteError
	case errors.Is(err, articles.ErrSchedule):
		return scheduleError
	case errors.Is(err, articles.ErrApproval):
		return approvalError
	case errors.Is(err, articles.ErrReceipt):
		return receiptError
	case errors.Is(err, articles.ErrConflict):
		return conflict
	default:
		return storage
	}
}

type handler struct{ service usecase.Service }

// Mount wires an unlocked local preview. A configured installation should
// use MountPolicy. Both expect a SQLite store isolated to one workspace.
func Mount(mux *http.ServeMux, db *sql.DB) error { return MountPolicy(mux, db, nil) }

func MountPolicy(mux *http.ServeMux, db *sql.DB, source plans.Source) error {
	return MountEditors(mux, db, source, false)
}

// MountEditors checks restricted formats before admitting writes. Reading,
// deleting or cancelling existing work stays available after a plan change.
func MountEditors(mux *http.ServeMux, db *sql.DB, source plans.Source, enforce bool) error {
	store, err := sqlite.Open(db)
	if err != nil {
		return err
	}
	h := handler{usecase.Service{Store: store, Now: time.Now, Rules: source, EnforceEditor: enforce}}
	h.mount(mux)
	return nil
}

func (h *handler) mount(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/articles", h.list)
	mux.HandleFunc("GET /api/articles/due", h.due)
	mux.HandleFunc("GET /api/articles/{id}", h.get)
	for _, cms := range []string{"wordpress", "ghost"} {
		mux.HandleFunc("GET /api/articles/{id}/"+cms, func(w http.ResponseWriter, r *http.Request) {
			h.preview(w, r, cms)
		})
	}
	mux.HandleFunc("PUT /api/articles/{id}", h.mutate("save"))
	mux.HandleFunc("DELETE /api/articles/{id}", h.mutate("delete"))
	for _, action := range []string{"submit", "approve", "cancel", "reopen", "confirm"} {
		mux.HandleFunc("POST /api/articles/{id}/"+action, h.mutate(action))
	}
}

func reply(w http.ResponseWriter, data any, err error) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if err != nil {
		p := responseProblem(err)
		w.WriteHeader(p.status)
		data = p
	}
	_ = json.NewEncoder(w).Encode(data)
}

func readBody(w http.ResponseWriter, r *http.Request, limit int64, data any) error {
	kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if kind != "application/json" {
		return invalid
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, limit))
	if err != nil || !utf8.Valid(raw) {
		return invalid
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if dec.Decode(data) != nil || dec.Decode(new(any)) != io.EOF {
		return invalid
	}
	return nil
}

func revision(r *http.Request) (int64, error) {
	values := r.URL.Query()["revision"]
	if len(values) != 1 {
		return 0, invalid
	}
	n, err := strconv.ParseInt(values[0], 10, 64)
	if err != nil || n < 1 {
		return 0, invalid
	}
	return n, nil
}

func (h *handler) list(w http.ResponseWriter, r *http.Request) {
	items, err := h.service.Store.List(r.Context())
	reply(w, items, err)
}

func (h *handler) due(w http.ResponseWriter, r *http.Request) {
	n, err := h.service.Store.Due(r.Context(), h.service.Now())
	reply(w, map[string]int{"due": n}, err)
}

func (h *handler) get(w http.ResponseWriter, r *http.Request) {
	a, err := h.service.Store.Load(r.Context(), r.PathValue("id"))
	reply(w, a, err)
}

func (h *handler) preview(w http.ResponseWriter, r *http.Request, cms string) {
	rev, err := revision(r)
	if err != nil {
		reply(w, nil, err)
		return
	}
	a, err := h.service.Store.Load(r.Context(), r.PathValue("id"))
	if err != nil {
		reply(w, nil, err)
		return
	}
	if a.Revision != rev {
		reply(w, nil, conflict)
		return
	}
	if err := h.service.CheckHandoff(r.Context(), a); err != nil {
		reply(w, nil, err)
		return
	}
	payload, err := requestPreview(a, cms, h.service.Now())
	reply(w, payload, err)
}

func (h *handler) mutate(action string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		if !articles.ValidID(id) || id == "due" {
			reply(w, nil, invalid)
			return
		}
		var a articles.Article
		var d articles.Decision
		var err error
		switch action {
		case "save":
			err = readBody(w, r, 4<<20, &a)
			if a.ID != id {
				err = invalid
			}
			d.Revision = a.Revision
		case "delete":
			d.Revision, err = revision(r)
		default:
			err = readBody(w, r, 8192, &d)
		}
		if err != nil || d.Revision < 0 || (action != "save" && d.Revision == 0) {
			reply(w, nil, invalid)
			return
		}
		result, err := h.service.Update(r.Context(), id, action, a, d)
		if action == "delete" {
			reply(w, map[string]bool{"deleted": true}, err)
			return
		}
		reply(w, result, err)
	}
}
