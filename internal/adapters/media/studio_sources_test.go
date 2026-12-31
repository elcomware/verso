package media

import (
	"crypto/rand"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
)

// Run the actual provider adapters, catalogue, short-lived tickets and raster
// import against deterministic upstream replies. No provider account or live
// network connection is required. Credits and remote IDs are test data.
func TestStudioSourcesCapture(t *testing.T) {
	if os.Getenv("STUDIO_SOURCES_CAPTURE") != "1" {
		t.Skip("Run packaging/checks/acceptance.sh provider-search")
	}
	root := filepath.Join("..", "..", "..")
	images := map[string]string{}
	results := []map[string]any{}
	for i, name := range []string{"clay", "facade", "haven", "chair", "valley", "essence", "catch", "speaker"} {
		file, err := os.ReadFile(filepath.Join(root, "assets", "builtin", "images", "photographs", name+".jpg"))
		if err != nil {
			t.Fatal(err)
		}
		id := fmt.Sprintf("01234567-1111-2222-3333-%012d", i+1)
		images[id] = string(file)
		results = append(results, map[string]any{
			"id": id, "title": name, "creator": "Creative Studio", "url": "https://pd.w.org/" + id + ".jpg",
			"foreign_landing_url": "https://wordpress.org/photos/photo/" + id + "/", "width": 621, "height": 621,
			"license": "by", "license_version": "4.0", "license_url": "https://creativecommons.org/licenses/by/4.0/",
		})
	}
	var wikimedia, filtered atomic.Int32
	transport := fake(func(r *http.Request) *http.Response {
		if r.Method != "GET" || r.URL.Scheme != "https" || r.Header.Get("Authorization") != "" {
			t.Error("Unexpected provider request")
			return response(403, "")
		}
		if r.Header.Get("Accept") != "application/json" {
			for id, file := range images {
				if strings.Contains(r.URL.Path, id) {
					return response(200, file)
				}
			}
			return response(200, images[results[2]["id"].(string)])
		}
		switch r.URL.Host {
		case "api.openverse.org":
			q := r.URL.Query()
			if q.Get("q") != "studio" {
				t.Error("Unexpected search text")
			}
			if q.Get("aspect_ratio") == "square" && q.Get("license") == "by" {
				filtered.Add(1)
			}
			n, _ := strconv.Atoi(q.Get("page_size"))
			raw, _ := json.Marshal(map[string]any{"page_count": 1, "results": results[:min(n, len(results))]})
			return response(200, string(raw))
		case "commons.wikimedia.org":
			if wikimedia.Add(1) == 1 {
				return response(503, "")
			}
			return response(200, wikiData)
		case "api.artic.edu":
			return response(200, museumData)
		}
		t.Error("Unexpected provider")
		return response(501, "")
	})
	mux := http.NewServeMux()
	mount(mux, credentials{}, transport)
	token := rand.Text()
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Source-Test") != token {
			http.NotFound(w, r)
			return
		}
		mux.ServeHTTP(w, r)
	}))
	defer api.Close()
	cmd := exec.CommandContext(t.Context(), "node", "tests/e2e/provider-search.e2e.mjs")
	cmd.Dir = filepath.Join(root, "frontend")
	cmd.Env = append(os.Environ(), "STUDIO_SOURCES_ROOT="+api.URL, "STUDIO_SOURCES_TOKEN="+token)
	cmd.Stdout, cmd.Stderr = os.Stdout, os.Stderr
	if err := cmd.Run(); err != nil {
		t.Fatal(err)
	}
	if wikimedia.Load() < 2 || filtered.Load() != 1 {
		t.Fatal("Retries and filters must reach the intended providers")
	}
}
