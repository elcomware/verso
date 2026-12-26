package accountbridge

import (
	"bytes"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/elcomware/social-studio/internal/collection"
)

func TestPrivateInstallation(t *testing.T) {
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatal(err)
	}
	s := session{strings.Repeat("2", 32), "user@example.test", time.Now().Add(12 * time.Hour), "local-test"}
	p := collection.Pack{Account: s.AccountID, Until: s.Expiry.Unix(), Marks: [][]byte{buf.Bytes(), buf.Bytes(), buf.Bytes()}, Catalogue: []byte(`{"name":"Test collection"}`)}
	var code atomic.Int32
	code.Store(200)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+s.Token {
			w.WriteHeader(401)
			return
		}
		w.WriteHeader(int(code.Load()))
		if code.Load() == 200 {
			_ = json.NewEncoder(w).Encode(p)
		}
	}))
	defer server.Close()
	b := &bridge{dir: t.TempDir(), active: &workspace{generation: "generation", session: s, stop: func() {}}, remote: remote{origin: server.URL, client: server.Client()}}
	if err := os.MkdirAll(filepath.Dir(b.file(s)), 0700); err != nil {
		t.Fatal(err)
	}
	call := func(method string, path string, status int) string {
		t.Helper()
		req := httptest.NewRequest(method, "/api/account/"+path, nil)
		req.Header.Set(workspaceHeader, "generation")
		w := httptest.NewRecorder()
		b.ServeHTTP(w, req)
		if w.Code != status || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s status %d want %d", method, w.Code, status)
		}
		return w.Body.String()
	}
	if !strings.Contains(call("GET", "collection", 200), `"installed":false`) {
		t.Fatal("preview installed")
	}
	code.Store(503)
	call("POST", "collection", 503)
	call("GET", "collection", 503)
	code.Store(200)
	call("POST", "collection", 200)
	data, err := os.ReadFile(b.file(s))
	if err != nil || bytes.Contains(data, []byte("Test collection")) {
		t.Fatal("cache not sealed", err)
	}
	code.Store(503)
	if !strings.Contains(call("GET", "collection", 200), `"offline":true`) {
		t.Fatal("offline open")
	}
	call("GET", "legacy-marks", 200)
	other := s
	other.Token = "another-session"
	if _, ok := b.cached(other); ok {
		t.Fatal("cache crossed sessions")
	}
	other = s
	other.AccountID = strings.Repeat("9", 32)
	if _, ok := b.cached(other); ok {
		t.Fatal("cache crossed accounts")
	}
	data[len(data)-1] ^= 1
	if err = os.WriteFile(b.file(s), data, 0600); err != nil {
		t.Fatal(err)
	}
	call("GET", "collection", 503)
	stale := p
	stale.Until = time.Now().Unix() - 1
	if err = b.install(s, stale); err != nil {
		t.Fatal(err)
	}
	call("GET", "collection", 503)
	code.Store(200)
	call("POST", "collection", 200)
	code.Store(404)
	call("GET", "collection", 403)
	if _, err = os.Stat(b.file(s)); !os.IsNotExist(err) {
		t.Fatal("revoked cache retained")
	}
	code.Store(200)
	call("POST", "collection", 200)
	call("DELETE", "collection", 204)
	if _, ok := b.cached(s); ok {
		t.Fatal("removed cache retained")
	}
}
