package features

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"testing/fstest"
)

func manifest(raw string) fstest.MapFS {
	return fstest.MapFS{"features.json": &fstest.MapFile{Data: []byte(raw)}}
}

func TestStrictReleaseManifest(t *testing.T) {
	for _, files := range []fstest.MapFS{{}, manifest(`{"disabled":[]}`)} {
		set, err := Read(files)
		if err != nil || set != (Set{}) {
			t.Fatalf("default: %+v %v", set, err)
		}
	}
	for _, raw := range []string{"", "null", "{}", "[]", `{"disabled":null}`, `{"disabled":false}`, `{"disabled":[1]}`,
		`{"disabled":["typo"]}`, `{"disabled":["AI"]}`, `{"disabled":["plans","plans"]}`, `{"disabled":[],"enabled":[]}`, `{"disabled":[],"disabled":[]}`, `{"disabled":[]} {}`} {
		if _, err := Read(manifest(raw)); err == nil {
			t.Errorf("accepted malformed manifest %q", raw)
		}
	}
}

func TestDisabledModules(t *testing.T) {
	set, err := Read(manifest(`{"disabled":["articles","video","ai","packs","plans","planner","google","teams"]}`))
	if err != nil {
		t.Fatal(err)
	}
	for key, m := range modules {
		if set.Enabled(m) {
			t.Errorf("enabled %s", key)
		}
	}
	h := set.Protect(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204) }))
	check := func(method, path string, status int) {
		t.Helper()
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(method, "/api/"+path, nil))
		if w.Code != status {
			t.Errorf("%s %s: got %d want %d", method, path, w.Code, status)
		}
	}
	for _, p := range []string{"account/request", "account/verify", "account/server", "account/organisations", "account/google/start", "account/google/status", "account/collection", "account/legacy-marks", "account/policy",
		"billing/activate", "billing/deactivate", "articles", "articles/example", "drive/download", "media/generation/generate", "pack-media", "pack-catalog", "channels/profiles", "deliveries/due", "project-sync", "project-sources/p/s/0", "kit-releases", "v1/workspaces/id/projects", "v1/workspaces/id/jobs/due"} {
		check("GET", p, 404)
		check("POST", p, 404)
	}
	check("POST", "billing", 404)
	check("POST", "account/logout", 204)
	for _, p := range []string{"health", "billing", "projects", "projects/design", "kits", "media/search", "media/recordings"} {
		check("GET", p, 204)
	}
}
func TestIndependentFlags(t *testing.T) {
	noPlanner := Set{Planner}
	if !noPlanner.allowed("PUT", "/api/articles/draft") || noPlanner.allowed("POST", "/api/articles/draft/submit") ||
		noPlanner.allowed("GET", "/api/articles/due") {
		t.Fatal("article storage must work independently of the scheduling queue")
	}
	if noPlanner.allowed("GET", "/api/v1/workspaces/id/jobs") || noPlanner.allowed("POST", "/api/v1/workspaces/id/jobs/p/approve") || !noPlanner.allowed("GET", "/api/v1/workspaces/id/projects") {
		t.Fatal("workspace alias ignored planner flag")
	}
	for _, s := range []Set{{Drive}, {Teams}} {
		if !s.allowed("POST", "/api/account/google/start") || !s.allowed("POST", "/api/account/logout") {
			t.Fatal("local login requires neither Drive nor Teams")
		}
	}
}
