package host

import (
	"bytes"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// Wails 3.2's Android asset loader maps / to /index.html. It accepts only
// a nonempty 200 and cannot follow redirects. Use a recorder, not an HTTP
// client that could silently follow a 301 and hide the regression.
func TestAndroidStartupAssets(t *testing.T) {
	handler, stop, err := fixtureHost().studioHandler(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	check := func(path, name string) {
		t.Helper()
		r := httptest.NewRequest("GET", "https://wails.localhost"+path, nil)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != http.StatusOK || w.Header().Get("Location") != "" || w.Body.Len() == 0 {
			t.Fatalf("%s: status %d, Location %q, bytes %d", path, w.Code, w.Header().Get("Location"), w.Body.Len())
		}
		expected, err := fs.ReadFile(bundle, name)
		if err != nil || !bytes.Equal(w.Body.Bytes(), expected) {
			t.Fatalf("%s: expected embedded %s, read error %v", path, name, err)
		}
		if name == "frontend/dist/index.html" && !strings.HasPrefix(w.Header().Get("Content-Type"), "text/html") {
			t.Fatalf("%s: wrong document type %s", path, w.Header().Get("Content-Type"))
		}
	}
	check("/index.html", "frontend/dist/index.html")
	check("/", "frontend/dist/index.html")
	check("/index.html?host=desktop", "frontend/dist/index.html")
	err = fs.WalkDir(bundle, "frontend/dist", func(name string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			path := strings.TrimPrefix(name, "frontend/dist")
			if path == "/host-notices.json" {
				// Build-only inventory is checked against linked executable
				// before the separate text disclosure is made available.
				for _, method := range []string{"GET", "HEAD", "POST"} {
					w := httptest.NewRecorder()
					handler.ServeHTTP(w, httptest.NewRequest(method, "https://wails.localhost"+path, nil))
					if w.Code != http.StatusNotFound {
						t.Fatalf("%s %s unexpectedly exposed private build resource: %d", method, path, w.Code)
					}
				}
			} else {
				check(path, name)
			}
		}
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
}
