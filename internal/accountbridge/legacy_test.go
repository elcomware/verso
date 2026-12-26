package accountbridge

import (
	"bytes"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestLegacyWorkspace(t *testing.T) {
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatal(err)
	}
	id := strings.Repeat("1", 32)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/legacy-marks" || r.Header.Get("Authorization") != "Bearer local-fixture" {
			http.Error(w, "denied", 403)
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"accountId": id, "marks": [][]byte{buf.Bytes(), buf.Bytes(), buf.Bytes()}})
	}))
	defer server.Close()
	b := &bridge{active: &workspace{generation: "one"}, remote: remote{origin: server.URL, client: server.Client()}}
	call := func(generation string, want int) {
		t.Helper()
		r := httptest.NewRequest("GET", "/api/account/legacy-marks", nil)
		r.Header.Set(workspaceHeader, generation)
		w := httptest.NewRecorder()
		b.ServeHTTP(w, r)
		if w.Code != want || w.Header().Get("Cache-Control") != "no-store" || strings.Contains(w.Body.String(), "iVBOR") != (want == 200) || strings.Contains(w.Body.String(), id) {
			t.Fatalf("status %d, wanted %d", w.Code, want)
		}
	}
	call("one", 403)
	b.active.session = session{id, "one@example.test", time.Now().Add(time.Hour), "local-fixture"}
	call("wrong", 409)
	call("one", 200)
	b.active.AccountID = strings.Repeat("2", 32)
	call("one", 403)
	b.active.AccountID = id
	b.active.Expiry = time.Now().Add(-time.Minute)
	call("one", 403)
	b.active.session = session{}
	call("one", 403)
}
