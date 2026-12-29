package host

import (
	"database/sql"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/elcomware/verso/internal/adapters/media"
)

// Existing workspace tests deliberately exercise all modules irrespective
// of the embedded web build.
var openStudio = release{Services: fixtureHost().Services}.openStudio

func TestStudioReleaseLeavesDisabledStoresUntouched(t *testing.T) {
	dir := t.TempDir()
	fixture := func(raw string) fstest.MapFS {
		return fstest.MapFS{"features.json": &fstest.MapFile{Data: []byte(raw)}}
	}
	bad := fixture(`{"disabled":["'unknown'"]}`)
	if _, _, err := fixtureHost().studioRelease(dir, bad); err == nil {
		t.Fatal("invalid manifest opened stores")
	}
	chosen := filepath.Join(dir, "account-origin.txt")
	const saved = "https://account.example.org"
	if err := os.WriteFile(chosen, []byte(saved), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("STUDIO_ACCOUNT_URL", "malformed account address")
	t.Setenv("STUDIO_PUBLISHER_ACCOUNT_ID", "invalid publisher")
	t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", "invalid product")
	files := fixture(`{"disabled":["video","articles","ai","packs","plans","google","drive","planner","teams"]}`)
	h, stop, err := fixtureHost().studioRelease(dir, files)
	if err != nil {
		t.Fatal(err)
	}
	request := func(method, route, body string, want int) string {
		t.Helper()
		w := httptest.NewRecorder()
		r := httptest.NewRequest(method, "/api/"+route, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s got %d, want %d: %s", method, route, w.Code, want, w.Body.String())
		}
		return w.Body.String()
	}
	func() {
		defer stop()
		got := request("GET", "billing", "", 200)
		if !strings.Contains(got, `"tier":"free"`) || !strings.Contains(got, `"preview":false`) || strings.Contains(got, "accountEnabled") {
			t.Fatal("unexpected privileges", got)
		}
		for _, p := range []string{"account/server", "account/google/start", "billing/activate", "billing/deactivate", "media/generation/start", "drive", "articles", "pack-media/step", "deliveries"} {
			request("POST", p, "{}", 404)
		}
		request("GET", "media/sources", "", 200)
		request("GET", "kits", "", 200)
		const design = `{"schema":1,"id":"intro","name":"Intro","revision":0,
		"updated":"2026-01-01T00:00:00.000Z","locale":"fr","format":"portrait",
		"pages":[{"id":"page-1","zoom":100,"size":90,"align":"left","logo":"full",
		"accent":"gold","duration":5,"en":{"title":"Welcome"},"fr":{"title":"Bienvenue"}}]}`
		request(http.MethodPut, "projects/intro", design, 200)
	}()
	if b, err := os.ReadFile(chosen); err != nil || string(b) != saved {
		t.Fatal("modified server selection")
	}
	db, err := sql.Open("sqlite", filepath.Join(dir, "studio.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	var count int
	if err = db.QueryRow("SELECT COUNT(*) FROM sqlite_master WHERE name IN ('deliveries','articles','media_installed')").Scan(&count); err != nil || count != 0 {
		t.Fatal("disabled stores started", count, err)
	}
	h, stop, err = fixtureHost().studioRelease(dir, files)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	if got := request("GET", "projects/intro", "", 200); !strings.Contains(got, "Bienvenue") {
		t.Fatal("guest design lost")
	}
}

// Compiled-out modules must not reveal even a policy rejection.
func routeStatus(present bool, status int) int {
	if !present {
		return http.StatusNotFound
	}
	return status
}

func TestPlanBuildProtectsLocalWrites(t *testing.T) {
	files := fstest.MapFS{
		"features.json":    &fstest.MapFile{Data: []byte(`{"disabled":[]}`)},
		"plan-access.json": &fstest.MapFile{Data: []byte(`{"agent":["max","ultimate"],"books":["max","ultimate"],"articles":["free"],"ai":[],"packs":["ultimate"],"assets.online":["mini"]}`)},
	}
	h, stop, err := fixtureHost().studioRelease(t.TempDir(), files)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	request := func(method, path, body string, want int) {
		t.Helper()
		r := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s got %d want %d: %s", method, path, w.Code, want, w.Body.String())
		}
	}
	request("GET", "billing", "", 200)
	request("GET", "media/sources", "", 403)
	request("GET", "media/generation/providers", "", routeStatus(media.GenerationBuilt, 403))
	request("GET", "pack-media", "", routeStatus(omittedPacks == 0, 403))
	request("PUT", "articles/book", `{"id":"book","title":"Guide","kind":"book","locale":"en","cms":"manual","zone":"Africa/Lome","blocks":[{"id":"p","kind":"paragraph","text":"Intro"}]}`, routeStatus(omittedArticles == 0, 403))
	request("PUT", "articles/post", `{"id":"post","title":"Post","kind":"article","locale":"en","cms":"manual","zone":"Africa/Lome","blocks":[{"id":"p","kind":"paragraph","text":"Intro"}]}`, routeStatus(omittedArticles == 0, 200))
	request("GET", "articles/post", "", routeStatus(omittedArticles == 0, 200))
}
