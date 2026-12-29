package accountbridge

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func TestOrganisationSwitchRestoresOnlySelectedSpace(t *testing.T) {
	person := strings.Repeat("a", 32)
	id := strings.Repeat("b", 32)
	user := session{person, "person@example.test", time.Now().Add(time.Hour), "session"}
	var offline, removed atomic.Bool
	host := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if offline.Load() {
			w.WriteHeader(503)
			return
		}
		v := result{AccountID: person, Email: user.Email, SessionExpiry: user.Expiry, Tier: plans.Free, Workspace: syncservice.Membership(person, "owner", true), ProjectSync: true}
		if strings.HasPrefix(r.URL.Path, "/organisations/"+id+"/v1/") {
			v.Workspace = syncservice.Team(projectsync.Organisation{ID: id, Role: "editor", Name: "Studio XYZ", Zone: "Africa/Lome", Locale: "fr"}, true)
			if removed.Load() {
				v.Workspace = syncservice.Membership(id, "revoked", false)
			}
		}
		_ = json.NewEncoder(w).Encode(v)
	}))
	defer host.Close()
	root := t.TempDir()
	dir, err := originDir(root, host.URL)
	if err != nil {
		t.Fatal(err)
	}
	if err = storeSession(dir, user); err != nil {
		t.Fatal(err)
	}
	var path string
	var connected bool
	cfg := Config{Origin: host.URL, Directory: root, Device: "test", PublisherID: person, Open: func(p string, c bool, src plans.Source, cloud projectsync.Remote) (http.Handler, func(), error) {
		path = p
		connected = c
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) }), func() {}, nil
	}}
	h, close, err := New(cfg)
	if err != nil {
		t.Fatal(err)
	}
	invoke := func(route, gen, body string, want int) (string, result) {
		t.Helper()
		method := "GET"
		if body != "" {
			method = "POST"
		}
		req := httptest.NewRequest(method, "/api/"+route, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set(workspaceHeader, gen)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("route %s got %d want %d", route, w.Code, want)
		}
		var v result
		if w.Body.Len() > 0 {
			if err := json.Unmarshal(w.Body.Bytes(), &v); err != nil {
				t.Fatal(err)
			}
		}
		return w.Header().Get(workspaceHeader), v
	}
	gen, _ := invoke("billing", "", "", 200)
	if !connected {
		t.Fatal("personal credentials missing")
	}
	route := "account/organisations/switch"
	invoke(route, gen, `{"id":"../outside"}`, 400)
	invoke(route, gen, `{"id":"`+strings.Repeat("c", 32)+`"}`, 403)
	next, v := invoke(route, gen, `{"id":"`+id+`"}`, 200)
	if v.Workspace.ID != id || v.AccountID != person || connected || gen == next || path != filepath.Join(dir, "profile-"+person, "organisations", id) {
		t.Fatal(path, connected, v.Workspace)
	}
	invoke("projects", gen, "", 409)
	invoke("account/collection", next, "", 403)
	invoke("v1/workspaces/"+person+"/projects", next, "", 403)
	invoke("v1/workspaces/"+id+"/projects", next, "", 200)
	close()
	offline.Store(true)
	h, close, err = New(cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer close()
	resumed, state := invoke("billing", "", "", 200)
	if state.Workspace.ID != id || state.Workspace.Role != "editor" || state.Workspace.Allows("jobs.write") || state.Workspace.Allows("projects.sync") || connected {
		t.Fatal(state.Workspace)
	}
	invoke("projects", resumed, "", 200)
	offline.Store(false)
	removed.Store(true)
	invoke("projects", resumed, "", 403)
	offline.Store(true)
	invoke("projects", resumed, "", 403)
	offline.Store(false)
	returned, v := invoke(route, resumed, `{"id":"`+person+`"}`, 200)
	if !connected || returned == resumed || v.Workspace.ID != person {
		t.Fatal("could not return to personal workspace")
	}
}
