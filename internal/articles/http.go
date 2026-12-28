package articles

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"time"
	"unicode/utf8"

	"github.com/elcomware/verso/internal/plans"
)

const table = `
CREATE TABLE IF NOT EXISTS articles (
 id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('draft','awaiting','queued','cancelled','confirmed','deleted')),
 scheduled_ms INTEGER,
 updated_ms INTEGER NOT NULL,
 summary TEXT,
 blocks TEXT,
 CHECK ((status='deleted' AND summary IS NULL AND blocks IS NULL) OR
        (status!='deleted' AND summary IS NOT NULL AND blocks IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS articles_due ON articles(status,scheduled_ms);
CREATE INDEX IF NOT EXISTS articles_updated ON articles(updated_ms DESC,id);`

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

type handler struct {
	enforceEditor bool
	db            *sql.DB
	now           func() time.Time
	rules         plans.Source
}

// Mount wires an unlocked local preview. A configured installation should
// use MountPolicy. Both expect a SQLite store isolated to one workspace.
func Mount(mux *http.ServeMux, db *sql.DB) error { return MountPolicy(mux, db, nil) }

func MountPolicy(mux *http.ServeMux, db *sql.DB, source plans.Source) error {
	return MountEditors(mux, db, source, false)
}

// MountEditors checks restricted formats before admitting writes. Reading,
// deleting or cancelling existing work stays available after a plan change.
func MountEditors(mux *http.ServeMux, db *sql.DB, source plans.Source, enforce bool) error {
	return (&handler{db: db, now: time.Now, rules: source, enforceEditor: enforce}).mount(mux)
}

func (h *handler) mount(mux *http.ServeMux) error {
	if _, err := h.db.Exec(table); err != nil {
		return err
	}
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
	return nil
}

func reply(w http.ResponseWriter, data any, err error) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if err != nil {
		var p *problem
		if !errors.As(err, &p) {
			p = storage
		}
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
	rows, err := h.db.QueryContext(r.Context(), "SELECT summary FROM articles WHERE status!='deleted' ORDER BY updated_ms DESC,id")
	if err != nil {
		reply(w, nil, err)
		return
	}
	defer rows.Close()
	out := []summary{}
	for rows.Next() {
		var meta []byte
		var s summary
		if rows.Scan(&meta) != nil || json.Unmarshal(meta, &s) != nil {
			reply(w, nil, storage)
			return
		}
		// A list preview must not transfer full resolution private photos.
		// The complete artwork is loaded on opening the saved revision.
		if s.Layout != nil && s.Layout.Cover != nil {
			c := s.Layout.Cover
			visible := make([]coverElement, 0, len(c.Elements))
			for _, e := range c.Elements {
				if e.Kind != "photo" {
					visible = append(visible, e)
				}
			}
			c.Elements = visible
		}
		out = append(out, s)
	}
	reply(w, out, rows.Err())
}

func (h *handler) due(w http.ResponseWriter, r *http.Request) {
	var n int
	err := h.db.QueryRowContext(r.Context(), "SELECT count(*) FROM articles WHERE status='queued' AND scheduled_ms<=?", h.now().UnixMilli()).Scan(&n)
	reply(w, map[string]int{"due": n}, err)
}

type reader interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

func load(ctx context.Context, db reader, id string) (article, error) {
	var a article
	var meta, body []byte
	err := db.QueryRowContext(ctx, "SELECT summary,blocks FROM articles WHERE id=? AND status!='deleted'", id).Scan(&meta, &body)
	if errors.Is(err, sql.ErrNoRows) {
		return a, missing
	}
	if err != nil || json.Unmarshal(meta, &a.summary) != nil || json.Unmarshal(body, &a.Blocks) != nil || a.ID != id {
		return a, storage
	}
	return a, nil
}

func (h *handler) get(w http.ResponseWriter, r *http.Request) {
	a, err := load(r.Context(), h.db, r.PathValue("id"))
	reply(w, a, err)
}

func (h *handler) preview(w http.ResponseWriter, r *http.Request, cms string) {
	rev, err := revision(r)
	if err != nil {
		reply(w, nil, err)
		return
	}
	a, err := load(r.Context(), h.db, r.PathValue("id"))
	if err != nil {
		reply(w, nil, err)
		return
	}
	if a.Revision != rev {
		reply(w, nil, conflict)
		return
	}
	payload, err := a.requestPreview(cms, h.now())
	reply(w, payload, err)
}

func (h *handler) mutate(action string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		if !validID.MatchString(id) || id == "due" {
			reply(w, nil, invalid)
			return
		}
		var a article
		var d decision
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
		result, err := h.update(r.Context(), id, action, a, d)
		if action == "delete" {
			reply(w, map[string]bool{"deleted": true}, err)
			return
		}
		reply(w, result, err)
	}
}

func (h *handler) update(ctx context.Context, id, action string, next article, d decision) (article, error) {
	admit := action == "submit" || action == "approve"
	var rules plans.Rules
	if (admit || h.enforceEditor && action == "save") && h.rules != nil {
		rules = h.rules(ctx)
	}
	tx, err := h.db.BeginTx(ctx, nil)
	if err != nil {
		return article{}, err
	}
	defer tx.Rollback()
	now := h.now().UTC()
	var current article
	if d.Revision > 0 {
		current, err = load(ctx, tx, id)
		if err != nil {
			return article{}, err
		}
		if current.Revision != d.Revision || current.Status == "confirmed" {
			return article{}, conflict
		}
	}
	switch action {
	case "save":
		// The caller cannot manufacture an approval, receipt or state via PUT.
		next.reset("draft")
		if err = next.validate(false); err != nil {
			return article{}, err
		}
		if d.Revision > 0 && (current.Kind == "book") != (next.Kind == "book") {
			return article{}, conflict
		}
	case "delete":
		if current.Status != "draft" && current.Status != "cancelled" {
			return article{}, conflict
		}
		// Retire the opaque ID to prevent a stale device tab approving an
		// unrelated new draft with the same ID and revision after deletion.
		next.ID, next.Status = id, "deleted"
	default:
		next = current
		if err = next.change(action, d, now); err != nil {
			return article{}, err
		}
	}
	if h.enforceEditor && (admit || action == "save") {
		format := "articles"
		if next.Kind == "book" {
			format = "books"
		}
		if rules[format] != 1 {
			return article{}, editorDenied
		}
	}
	if admit && h.rules != nil {
		due, _ := time.Parse(time.RFC3339, next.ScheduledAt)
		if rules["publish.manual"] != 1 || (due.After(now) && rules["publish.schedule"] != 1) {
			return article{}, access
		}
		var count int
		err = tx.QueryRowContext(ctx, "SELECT count(*) FROM articles WHERE status IN ('awaiting','queued') AND id<>?", id).Scan(&count)
		if err != nil {
			return article{}, err
		}
		if count >= rules["queue"] {
			return article{}, access
		}
	}
	next.Revision = d.Revision + 1
	next.Updated = now.Format(time.RFC3339Nano)
	if err = store(ctx, tx, next, now); err != nil {
		return article{}, err
	}
	return next, tx.Commit()
}

func store(ctx context.Context, tx *sql.Tx, a article, now time.Time) error {
	var meta, body, due any
	if a.Status != "deleted" {
		raw, err := json.Marshal(a.summary)
		if err != nil {
			return err
		}
		blocks, err := json.Marshal(a.Blocks)
		if err != nil {
			return err
		}
		meta, body = string(raw), string(blocks)
		if a.ScheduledAt != "" {
			at, err := time.Parse(time.RFC3339, a.ScheduledAt)
			if err != nil {
				return scheduleError
			}
			// Round up rather than make handoff available before its instant.
			due = at.Add(time.Millisecond - time.Nanosecond).UnixMilli()
		}
	}
	var result sql.Result
	var err error
	if a.Revision == 1 {
		result, err = tx.ExecContext(ctx, `INSERT INTO articles(id,revision,status,scheduled_ms,updated_ms,summary,blocks)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`, a.ID, a.Revision, a.Status, due, now.UnixMilli(), meta, body)
	} else {
		result, err = tx.ExecContext(ctx, `UPDATE articles SET revision=?,status=?,scheduled_ms=?,updated_ms=?,summary=?,blocks=?
      WHERE id=? AND revision=? AND status NOT IN ('confirmed','deleted')`, a.Revision, a.Status, due, now.UnixMilli(), meta, body, a.ID, a.Revision-1)
	}
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n != 1 {
		return conflict
	}
	return err
}
