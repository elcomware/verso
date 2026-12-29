package accounts

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/adapters/accountbridge"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

// Exercise both sides of the private API together. The account database and
// local session storage are real. Only the Google provider is in memory.
func TestGoogleAcrossInstallations(t *testing.T) {
	provider := newGoogle(t)
	provider.setFreeCapability("sync.google", 1)
	server := httptest.NewServer(provider.s)
	defer server.Close()
	var account string
	for _, device := range []string{"Desktop", "Phone"} {
		h, stop, err := accountbridge.New(accountbridge.Config{Origin: server.URL, Directory: t.TempDir(), Device: device, Open: func(string, bool, plans.Source, projectsync.Remote) (http.Handler, func(), error) {
			return http.NotFoundHandler(), func() {}, nil
		}})
		if err != nil {
			t.Fatal(err)
		}
		defer stop()
		gen := ""
		invoke := func(path, body string) map[string]any {
			t.Helper()
			method := "GET"
			if body != "" {
				method = "POST"
			}
			r := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
			r.Header.Set("X-Studio-Workspace", gen)
			r.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			var result map[string]any
			if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &result) != nil {
				t.Fatalf("%s %s returned %d", device, path, w.Code)
			}
			for _, forbidden := range []string{gTestToken, gTestSecret, "requestId", `"token"`, `"accessToken"`} {
				if strings.Contains(w.Body.String(), forbidden) {
					t.Fatalf("non-public field on %s", path)
				}
			}
			gen = w.Header().Get("X-Studio-Workspace")
			if gen == "" {
				t.Fatal("missing local generation")
			}
			return result
		}
		invoke("billing", "")
		const path = "account/google/"
		if invoke(path+"status", "")["enabled"] != true {
			t.Fatal("missing Google option")
		}
		flow := func(mode string) map[string]any {
			t.Helper()
			start := invoke(path+"start", `{"mode":"`+mode+`"}`)
			u, err := url.Parse(start["url"].(string))
			if err != nil {
				t.Fatal("missing browser request")
			}
			q := u.Query()
			provider.challenge = q.Get("code_challenge")
			provider.scope = q.Get("scope")
			code := provider.callback(q.Get("state"), 200)
			return invoke(path+"finish", `{"code":"`+code+`"}`)
		}
		result := flow("login")
		if result["signedIn"] != true {
			t.Fatal("no account")
		}
		if account == "" {
			account = result["accountId"].(string)
		}
		if result["accountId"] != account {
			t.Fatal("duplicate account")
		}
		info := invoke(path+"status", "")
		if info["drive"] != false || info["linked"] != true {
			t.Fatal("Google sign-in granted Drive access")
		}
		if device == "Desktop" {
			flow("drive")
			if invoke(path+"status", "")["drive"] != true {
				t.Fatal("missing grant")
			}
		} else {
			flow("drive")
			invoke(path+"disconnect", "{}")
			if invoke(path+"status", "")["drive"] != false {
				t.Fatal("Drive stayed connected")
			}
		}
	}
}
