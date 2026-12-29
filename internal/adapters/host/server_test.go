//go:build server

package host

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync"
	"testing"

	"github.com/elcomware/verso/internal/domain/project"
)

const (
	webHost     = "127.0.0.1:7891"
	webProjects = "/api/projects"
	webProject  = webProjects + "/intro"
	// Same wire format as the browser, including both translations.
	intro = `{"schema":1,"id":"intro","name":"Présentation","revision":0,
		"updated":"2026-01-01T00:00:00.000Z","locale":"fr","format":"portrait",
		"pages":[{"id":"page-1","zoom":100,"size":90,"align":"left","logo":"full",
		"accent":"gold","duration":5,"en":{"title":"Welcome"},"fr":{"title":"Bienvenue"}}]}`
)

func openWebStudio(t *testing.T, directory string) (http.Handler, func()) {
	t.Helper()
	handler, stop, err := fixtureHost().studioHandler(directory)
	if err != nil {
		t.Fatal(err)
	}
	// Some tests reopen the same store before their cleanup runs.
	closeStudio := sync.OnceFunc(stop)
	t.Cleanup(closeStudio)
	return localHandler(handler, 7891), closeStudio
}

func browserRequest(method, path, body string) *http.Request {
	r := httptest.NewRequest(method, "http://"+webHost+path, strings.NewReader(body))
	if body != "" {
		r.Header.Set("Content-Type", "application/json")
	}
	if method != http.MethodGet {
		r.Header.Set("Origin", "http://"+webHost)
	}
	r.Header.Set("Sec-Fetch-Site", "same-origin")
	return r
}

func serveWeb(t *testing.T, h http.Handler, r *http.Request, want int) *httptest.ResponseRecorder {
	t.Helper()
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != want {
		t.Fatalf("%s %s returned %d, want %d: %.300s", r.Method, r.URL.Path, w.Code, want, w.Body.String())
	}
	return w
}

func readAPI[T any](t *testing.T, w *httptest.ResponseRecorder) T {
	t.Helper()
	if !strings.HasPrefix(w.Header().Get("Content-Type"), "application/json") || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("unexpected API headers: %v", w.Header())
	}
	var result T
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	return result
}

func TestWebProjectLifecycle(t *testing.T) {
	dir := t.TempDir()
	h, stop := openWebStudio(t, dir)
	list := func() []project.Summary {
		t.Helper()
		return readAPI[[]project.Summary](t, serveWeb(t, h, browserRequest("GET", webProjects, ""), 200))
	}
	load := func() project.Project {
		t.Helper()
		return readAPI[project.Project](t, serveWeb(t, h, browserRequest("GET", webProject, ""), 200))
	}

	if got := list(); got == nil || len(got) != 0 {
		t.Fatalf("want an empty JSON array, got %#v", got)
	}
	first := readAPI[project.Summary](t, serveWeb(t, h, browserRequest("PUT", webProject, intro), 200))
	if first.ID != "intro" || first.Revision != 1 || first.Name != "Présentation" || first.Updated.IsZero() {
		t.Fatalf("unexpected initial summary: %+v", first)
	}
	serveWeb(t, h, browserRequest("PUT", webProject, intro), 409)
	edit := load()
	if edit.Revision != 1 || !edit.Updated.Equal(first.Updated) || len(edit.Pages) != 1 ||
		edit.Pages[0].EN.Title != "Welcome" || edit.Pages[0].FR.Title != "Bienvenue" {
		t.Fatalf("initial project did not round-trip: %+v", edit)
	}
	edit.Name = "Annonce"
	edit.Pages[0].FR.Title = "Déjà disponible"
	body, err := json.Marshal(edit)
	if err != nil {
		t.Fatal(err)
	}
	second := readAPI[project.Summary](t, serveWeb(t, h, browserRequest("PUT", webProject, string(body)), 200))
	if second.Revision != 2 || second.ID != edit.ID || second.Name != edit.Name {
		t.Fatalf("unexpected edit summary: %+v", second)
	}
	stale := strings.Replace(string(body), "Annonce", "Outdated", 1)
	serveWeb(t, h, browserRequest("PUT", webProject, stale), 409)

	other, _ := openWebStudio(t, t.TempDir())
	serveWeb(t, other, browserRequest("GET", webProject, ""), 404)
	stop()
	h, _ = openWebStudio(t, dir)
	edit.Revision, edit.Updated = second.Revision, second.Updated
	if got := load(); !reflect.DeepEqual(got, edit) {
		t.Fatalf("wrong project after reopening SQLite: %+v", got)
	}
	if got := list(); len(got) != 1 || got[0].ID != edit.ID || got[0].Name != edit.Name ||
		got[0].Revision != 2 || got[0].Updated.UnixMilli() != edit.Updated.UnixMilli() {
		t.Fatalf("unexpected project list: %+v", got)
	}

	remove := func(revision string, status int) {
		t.Helper()
		req := browserRequest("DELETE", webProject, "")
		if revision != "" {
			req.Header.Set("If-Match", revision)
		}
		serveWeb(t, h, req, status)
	}
	remove("", 400)
	remove("invalid", 400)
	remove("1", 409)
	if got := load(); !reflect.DeepEqual(got, edit) {
		t.Fatal("an invalid or stale delete changed the project")
	}
	remove("2", 204)
	serveWeb(t, h, browserRequest("GET", webProject, ""), 404)
	if len(list()) != 0 {
		t.Fatal("deleted project still listed")
	}
}

func TestWebProjectValidation(t *testing.T) {
	h, _ := openWebStudio(t, t.TempDir())
	for name, body := range map[string]string{
		"invalid JSON":        "{",
		"trailing JSON":       intro + "{}",
		"ID differs from URL": strings.Replace(intro, "intro", "different", 1),
		"unsupported schema":  strings.Replace(intro, `"schema":1`, `"schema":999`, 1),
		"unknown field":       strings.Replace(intro, `"schema":1`, `"schema":1,"extra":1`, 1),
	} {
		t.Run(name, func(t *testing.T) {
			resp := serveWeb(t, h, browserRequest("PUT", webProject, body), 400)
			if readAPI[map[string]string](t, resp)["error"] == "" {
				t.Fatal("expected a useful validation error")
			}
		})
	}
	serveWeb(t, h, browserRequest("GET", webProject, ""), 404)
}

func TestWebLocalAccess(t *testing.T) {
	h, _ := openWebStudio(t, t.TempDir())
	root := serveWeb(t, h, browserRequest("GET", "/", ""), 200)
	if !strings.HasPrefix(root.Header().Get("Content-Type"), "text/html") || root.Body.Len() == 0 {
		t.Fatal("the server did not return the embedded application")
	}
	if !strings.Contains(root.Header().Get("Content-Security-Policy"), "frame-ancestors 'none'") ||
		root.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatal("missing local browser protections")
	}
	health := browserRequest("GET", "/api/health", "")
	health.Host = "localhost:7891"
	if got := readAPI[map[string]string](t, serveWeb(t, h, health, 200)); got["version"] != project.Version {
		t.Fatalf("unexpected app version: %v", got)
	}
	serveWeb(t, h, browserRequest("GET", "/api/unknown", ""), 404)

	for _, tc := range []struct{ name, host, origin, site string }{
		{"nonlocal host", "example.test:7891", "http://example.test:7891", "same-origin"},
		{"wrong port", "localhost:7900", "http://localhost:7900", "same-origin"},
		{"different origin", webHost, "http://localhost:7891", "same-site"},
		{"cross-site request", webHost, "", "cross-site"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := browserRequest("PUT", webProject, intro)
			r.Host = tc.host
			r.Header.Set("Origin", tc.origin)
			r.Header.Set("Sec-Fetch-Site", tc.site)
			serveWeb(t, h, r, 403)
		})
	}
	serveWeb(t, h, browserRequest("GET", webProject, ""), 404)
}

func TestCommercialAccessBoundary(t *testing.T) {
	t.Setenv("STUDIO_FREEMIUS_PACKS", `[{"name":"Edition 1","product":1,"plan":2}]`)
	t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", "")
	t.Setenv("STUDIO_FREEMIUS_PRO_PLAN_IDS", "")
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "true")
	local, _ := openWebStudio(t, t.TempDir())
	var status struct {
		Preview, Configured bool
		Tier                string
	}
	get := func(h http.Handler) {
		w := serveWeb(t, h, browserRequest("GET", "/api/billing", ""), 200)
		if err := json.Unmarshal(w.Body.Bytes(), &status); err != nil {
			t.Fatal(err)
		}
	}
	get(local)
	catalog := serveWeb(t, local, browserRequest("GET", "/api/pack-catalog", ""), routeStatus(omittedPacks == 0, 200))
	if omittedPacks == 0 && strings.TrimSpace(catalog.Body.String()) != "[]" {
		t.Fatal("sandbox or incomplete listing must not expose checkout")
	}
	if status.Preview != allowPreview || status.Configured || status.Tier != "free" {
		t.Fatal(status)
	}
	t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", "71")
	if _, _, err := fixtureHost().studioHandler(t.TempDir()); err == nil {
		t.Fatal("incomplete configuration must stop startup")
	}
	t.Setenv("STUDIO_FREEMIUS_PRO_PLAN_IDS", "79")
	if !allowPreview {
		if _, _, err := fixtureHost().studioHandler(t.TempDir()); err == nil {
			t.Fatal("sandbox must not be available in a commercial build")
		}
		t.Setenv("STUDIO_FREEMIUS_SANDBOX", "false")
	}
	configured, _ := openWebStudio(t, t.TempDir())
	status.Preview = false
	get(configured)
	if status.Preview || !status.Configured || status.Tier != "free" {
		t.Fatal(status)
	}
}
