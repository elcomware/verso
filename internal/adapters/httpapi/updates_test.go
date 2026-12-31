package httpapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestUpdateManifestOnlyAcceptsStableVersoRelease(t *testing.T) {
	s := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		for _, key := range []string{"Cookie", "Authorization", "X-Studio-Workspace", "Referer"} {
			if r.Header.Get(key) != "" {
				t.Error("private header sent")
			}
		}
		switch r.URL.Path {
		case "/release":
			w.Write([]byte(`{"product":"Verso","channel":"stable","version":"v3.2.1","ignored":"hidden"}`))
		case "/oversize":
			w.Write([]byte(strings.Repeat(" ", 8193) + `{"product":"Verso","channel":"stable","version":"1.0.0"}`))
		case "/beta":
			w.Write([]byte(`{"product":"Verso","channel":"beta","version":"1.0.0"}`))
		default:
			w.Write([]byte(`{"product":"Other","channel":"stable","version":"1.0.0"}`))
		}
	}))
	defer s.Close()
	if version, err := releaseVersion(context.Background(), s.Client(), s.URL+"/release"); err != nil || version != "v3.2.1" {
		t.Fatalf("release %q %v", version, err)
	}
	for _, u := range []string{s.URL + "/oversize", s.URL + "/other", s.URL + "/beta", s.URL + "/release?token=x", strings.Replace(s.URL, "https:", "http:", 1)} {
		if _, err := releaseVersion(context.Background(), s.Client(), u); err == nil {
			t.Fatalf("accepted %s", u)
		}
	}
	mux := http.NewServeMux()
	MountUpdates(mux, "")
	for path, code := range map[string]int{"/api/updates": 200, "/api/updates?source=other": 400} {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != code || (code == 200 && !strings.Contains(w.Body.String(), `"configured":false`)) {
			t.Error("unconfigured source should not check updates")
		}
	}
}
