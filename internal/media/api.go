// Package media connects the media catalog to the active workspace. Its
// references are in-memory, private to this workspace and short lived.
package media

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/elcomware/social-studio/internal/generation"
	"github.com/elcomware/social-studio/internal/media/core"
)

type ticket struct {
	item    core.Candidate
	expires time.Time
}
type refs struct {
	mu    sync.Mutex
	items map[string]ticket
	now   func() time.Time
}

func (r *refs) Remember(c core.Candidate) string {
	r.mu.Lock()
	defer r.mu.Unlock()
	now := r.now()
	var first string
	for id, t := range r.items {
		if !now.Before(t.expires) {
			delete(r.items, id)
			continue
		}
		if first == "" || t.expires.Before(r.items[first].expires) {
			first = id
		}
	}
	if len(r.items) >= 192 {
		delete(r.items, first)
	}
	id := rand.Text()
	c.ID = id
	r.items[id] = ticket{c, now.Add(20 * time.Minute)}
	return id
}
func (r *refs) Lookup(id string) (core.Candidate, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	t, ok := r.items[id]
	if !ok || !r.now().Before(t.expires) {
		delete(r.items, id)
		return core.Candidate{}, false
	}
	return t.item, true
}

func Mount(mux *http.ServeMux) {
	generation.Mount(mux)
	MountSearch(mux)
}

// MountSearch leaves all generation engines unregistered.
func MountSearch(mux *http.ServeMux) {
	providers := credentials{
		pexels:    strings.TrimSpace(os.Getenv("STUDIO_PEXELS_API_KEY")),
		pixabay:   strings.TrimSpace(os.Getenv("STUDIO_PIXABAY_API_KEY")),
		openverse: strings.TrimSpace(os.Getenv("STUDIO_OPENVERSE_TOKEN")),
	}
	mount(mux, providers, nil)
}
func mount(mux *http.ServeMux, keys credentials, transport http.RoundTripper) {
	client := &http.Client{Timeout: 10 * time.Second, Transport: transport, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	catalog := core.Catalog{
		Providers:  providers(client, keys),
		Images:     newImages(client),
		References: &refs{items: map[string]ticket{}, now: time.Now},
	}
	slots := make(chan struct{}, 2)
	handle := func(pattern string, op func(context.Context, *http.Request) (any, error)) {
		mux.HandleFunc(pattern, func(w http.ResponseWriter, r *http.Request) {
			select {
			case slots <- struct{}{}:
				defer func() { <-slots }()
			default:
				write(w, 429, map[string]string{"error": "Another image request is in progress. Try again shortly."})
				return
			}
			ctx, cancel := context.WithTimeout(r.Context(), 24*time.Second)
			defer cancel()
			v, err := op(ctx, r)
			if err == nil {
				write(w, 200, v)
				return
			}
			code := 400
			switch err {
			case core.ErrLimited:
				code = 429
			case core.ErrSource, core.ErrOffline:
				code = 503
			case core.ErrImage:
				code = 502
			case core.ErrExpired:
				code = 410
			}
			body := map[string]any{"error": err.Error()}
			if result, ok := v.(core.Result); ok {
				body["sources"] = result.Sources
			}
			write(w, code, body)
		})
	}
	mountRecordings(client, handle)
	mux.HandleFunc("GET /api/media/sources", func(w http.ResponseWriter, r *http.Request) {
		write(w, 200, map[string]any{"sources": catalog.Sources()})
	})
	handle("GET /api/media/search", func(ctx context.Context, r *http.Request) (any, error) {
		query, err := url.ParseQuery(r.URL.RawQuery)
		if err != nil || len(query["source"]) > 1 || (query.Has("source") && query.Get("source") == "") {
			return nil, core.ErrInvalid
		}
		value := func(k, def string) string {
			if v := query.Get(k); v != "" {
				return v
			}
			return def
		}
		n, _ := strconv.Atoi(value("page", "1"))
		return catalog.Search(ctx, core.Query{Text: strings.TrimSpace(query.Get("q")), Source: value("source", "all"), License: value("license", "all"), Orientation: value("orientation", "any"), Page: n})
	})
	handle("POST /api/media/import", func(ctx context.Context, r *http.Request) (any, error) {
		var in struct {
			ID string `json:"id"`
		}
		typ, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		d := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 512))
		d.DisallowUnknownFields()
		if typ != "application/json" || d.Decode(&in) != nil || d.Decode(&struct{}{}) != io.EOF || in.ID == "" {
			return nil, errors.New("Select an image from the search results.")
		}
		return catalog.Import(ctx, in.ID)
	})
}
func write(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
