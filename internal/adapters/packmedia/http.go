package packmedia

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/domain/project"
)

func Mount(mux *http.ServeMux, db *sql.DB, dir string, source plans.Source) error {
	s, err := newStore(db, dir, source)
	if err != nil {
		return err
	}
	mux.Handle("GET /api/pack-media", s)
	mux.Handle("GET /api/pack-media/preview", s)
	mux.Handle("GET /api/pack-media/discovery", s)
	for _, op := range []string{"step", "use", "remove"} {
		mux.Handle("POST /api/pack-media/"+op, s)
	}
	return nil
}

func (s *store) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	out := func(status int, v any) { w.WriteHeader(status); _ = json.NewEncoder(w).Encode(v) }
	fail := func(status int, msg string) { out(status, map[string]string{"error": msg}) }
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.initialize(); err != nil {
		fail(500, "storage")
		return
	}
	if r.URL.Path == "/api/pack-media/discovery" {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			fail(http.StatusMethodNotAllowed, "invalid")
			return
		}
		out(200, s.discoveryProjection())
		return
	}
	if r.URL.Path == "/api/pack-media" {
		var rules plans.Rules
		for _, p := range s.packs {
			if p.read != nil && p.ID != "studio-paper" {
				rules = s.rules(r.Context())
				break
			}
		}
		data, err := s.catalogue(rules)
		if err != nil {
			fail(500, "storage")
			return
		}
		out(200, data)
		return
	}
	if r.Method == "GET" {
		p := s.packs[r.URL.Query().Get("revision")]
		if p == nil || p.read == nil {
			fail(404, "missing")
			return
		}
		sel, err := p.selectItems([]string{r.URL.Query().Get("item")}, false)
		if err != nil {
			fail(404, "missing")
			return
		}
		a := sel[0]
		b, err := p.read(a, true, 0, maxPreview)
		if err != nil || hash(b) != a.Preview {
			fail(422, "damaged")
			return
		}
		out(200, map[string]any{"bytes": b})
		return
	}
	kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if kind != "application/json" {
		fail(415, "invalid")
		return
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32<<10))
	dec.DisallowUnknownFields()
	var req action
	if dec.Decode(&req) != nil || dec.Decode(new(any)) != io.EOF {
		fail(400, "invalid")
		return
	}
	p := s.packs[req.Revision]
	if p == nil {
		fail(409, "changed")
		return
	}
	items, err := p.selectItems(req.Items, r.URL.Path == "/api/pack-media/step")
	if err != nil {
		fail(400, "invalid")
		return
	}
	var result any
	if r.URL.Path == "/api/pack-media/remove" {
		n, e := s.remove(p, items)
		err = e
		result = map[string]int64{"freed": n}
	} else if p.read == nil || p.ID != "studio-paper" && !s.allowed(p, s.rules(r.Context())) {
		err = errAccess
	} else if r.URL.Path == "/api/pack-media/step" {
		done, written, e := s.step(r.Context(), p, items)
		err = e
		result = map[string]any{"done": done, "written": written}
	} else {
		if len(items) != 1 || !project.ValidID(req.Project) {
			fail(400, "invalid")
			return
		}
		data, e := s.use(p, items[0], req.Project, req.Offset)
		err = e
		result = map[string]any{"bytes": data}
	}
	switch {
	case err == nil:
		out(200, result)
	case errors.Is(err, errAccess):
		fail(403, "licence")
	case errors.Is(err, errPinned):
		fail(409, "pinned")
	case errors.Is(err, errSpace):
		fail(507, "space")
	case errors.Is(err, errIncomplete):
		fail(409, "incomplete")
	case errors.Is(err, errInvalid):
		fail(422, "damaged")
	default:
		fail(500, "storage")
	}
}
