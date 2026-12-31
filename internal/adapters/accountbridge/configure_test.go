package accountbridge

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

type probeTransport func(*http.Request) (*http.Response, error)

func (f probeTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestConfigureValidatesBeforeReplacingServer(t *testing.T) {
	dir := t.TempDir()
	cfg := Config{Directory: dir, Device: "linux", Open: func(string, bool, plans.Source, projectsync.Remote) (http.Handler, func(), error) {
		return http.NotFoundHandler(), func() {}, nil
	}}
	calls := 0
	client := &http.Client{Transport: probeTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.Method != "GET" || r.URL.Path != "/v1/google/status" || r.Header.Get("Authorization") != "" || r.Header.Get("Cookie") != "" {
			t.Fatal("unexpected probe")
		}
		payload := "{}"
		if r.URL.Host == "good.example.org" {
			payload = `{"enabled":true,"drive":false,"linked":false}`
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(payload))}, nil
	})}
	h, closeHost, err := configurable(cfg, client)
	if err != nil {
		t.Fatal(err)
	}
	defer closeHost()
	gen := ""
	change := func(origin string, want int) {
		t.Helper()
		req := httptest.NewRequest("POST", "/api/account/server", strings.NewReader(`{"origin":"`+origin+`"}`))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set(workspaceHeader, gen)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("%s got %d want %d %s", origin, w.Code, want, w.Body.String())
		}
	}
	change("http://bad.example.org", 400)
	change("https://good.example.org", 200)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", "/api/kits", nil))
	gen = w.Header().Get(workspaceHeader)
	change("https://bad.example.org", 503)
	got, err := os.ReadFile(filepath.Join(dir, "account-origin.txt"))
	if err != nil || string(got) != "https://good.example.org" || calls != 2 {
		t.Fatalf("previous server not preserved: %q, calls %d, err %v", got, calls, err)
	}
}
