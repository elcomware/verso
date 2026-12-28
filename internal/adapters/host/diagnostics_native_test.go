//go:build !server

package host

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/elcomware/verso/internal/adapters/native"
	"github.com/elcomware/verso/internal/infrastructure/logging/diagnostics"
)

func TestDeviceDiagnosticsArePersonalIPCOnly(t *testing.T) {
	t.Setenv("STUDIO_ACCOUNT_URL", "")
	t.Setenv("STUDIO_PUBLISHER_ACCOUNT_ID", "")
	dir := t.TempDir()
	logs := diagnostics.Native(dir, "")
	defer logs.Close()
	root := fstest.MapFS{"features.json": {Data: []byte(`{"disabled":["google"]}`)}}
	h, stop, err := fixtureHost().startRelease(dir, root, logs)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	b := Bridge{api: h, logs: logs}
	const header = "X-Studio-Workspace"
	const path = "/api/diagnostics"
	call := func(scope, method, path, body string, status int) native.Reply {
		t.Helper()
		reply, err := b.Request(t.Context(), method, path, body, map[string]string{header: scope, "Content-Type": "application/json"})
		if err != nil || reply.Status != status {
			t.Fatalf("%s %s got %d, expected %d: %s (%v)", method, path, reply.Status, status, reply.Body, err)
		}
		return reply
	}
	scope := call("", "GET", "/api/billing", "", 200).Headers[header]
	if scope == "" {
		t.Fatal("no device generation")
	}
	req := httptest.NewRequest("GET", path, nil)
	req.Header.Set(header, scope)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != 404 {
		t.Fatal("asset server exposed diagnostics", w.Code)
	}
	call("", "GET", path, "", 404)
	call("stale", "GET", path, "", 409)
	call(scope, "POST", path+"/events", `{"code":"ui.error"}`, 204)
	if _, err := b.Begin("secret private name.txt", -1); err == nil {
		t.Fatal("invalid size")
	}
	view := call(scope, "GET", path, "", 200)
	if !strings.Contains(view.Body, "ui.error") || !strings.Contains(view.Body, "export.open_failed") || strings.Contains(view.Body, "secret") || view.Headers["Cache-Control"] != "no-store" {
		t.Fatal(view)
	}
	const spaces = "/api/account/local-spaces"
	created := call(scope, "POST", spaces+"/create", `{"name":"Fixture","locale":"en","zone":"UTC"}`, 200)
	var selected struct {
		Created string `json:"created"`
	}
	if json.Unmarshal([]byte(created.Body), &selected) != nil || selected.Created == "" {
		t.Fatal(created)
	}
	client := call(scope, "POST", spaces+"/switch", `{"id":"`+selected.Created+`"}`, 200).Headers[header]
	call(client, "GET", path, "", 404)
	call(client, "DELETE", path, "", 404)
	call(client, "POST", path+"/events", `{"code":"ui.error"}`, 404)
	call(scope, "GET", path, "", 409)
	personal := call(client, "POST", spaces+"/switch", `{"id":"personal"}`, 200).Headers[header]
	if view = call(personal, "GET", path, "", 200); !strings.Contains(view.Body, "ui.error") {
		t.Fatal("history overwritten", view)
	}
}
