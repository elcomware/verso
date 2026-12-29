package accountbridge

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func TestWorkspaceChecksIdentityAndOfflineRole(t *testing.T) {
	user := session{strings.Repeat("a", 32), "editor@example.test", time.Now().Add(time.Hour), "fixture"}
	var mode atomic.Int32
	host := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+user.Token || r.URL.Path != "/v1/workspace" && r.URL.Path != "/v1/me" {
			t.Error("expected fresh workspace lookup")
			w.WriteHeader(400)
			return
		}
		v := result{AccountID: user.AccountID, Email: user.Email, Tier: plans.Free, SessionExpiry: user.Expiry, ProjectSync: true, Workspace: syncservice.Membership(user.AccountID, "editor", true)}
		switch mode.Load() {
		case 1:
			w.WriteHeader(503)
			return
		case 2:
			v.Workspace.ID = strings.Repeat("b", 32)
		case 3:
			v.Email = "other@example.test"
		case 4:
			v.Workspace = syncservice.Membership(user.AccountID, "revoked", true)
		case 5:
			v.AccountID = strings.Repeat("b", 32)
		case 6:
			v.Workspace = syncservice.Membership(user.AccountID, "owner", true)
		case 7:
			w.WriteHeader(401)
			return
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
	open := func(string, bool, plans.Source, projectsync.Remote) (http.Handler, func(), error) {
		return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(200) }), func() {}, nil
	}
	var h http.Handler
	var stop func()
	var generation string
	invoke := func(method, path string, want int) result {
		t.Helper()
		r := httptest.NewRequest(method, "/api/"+path, nil)
		r.Header.Set(workspaceHeader, generation)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s got %d want %d", method, path, w.Code, want)
		}
		generation = w.Header().Get(workspaceHeader)
		var v result
		if path == "billing" && json.Unmarshal(w.Body.Bytes(), &v) != nil {
			t.Fatal("invalid private grant")
		}
		return v
	}
	launch := func(role string) {
		t.Helper()
		if stop != nil {
			stop()
		}
		generation = ""
		h, stop, err = New(Config{Directory: root, Device: "test", Origin: host.URL, Open: open})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(stop)
		got := invoke("GET", "billing", 200).Workspace
		if got.Role != role || got.ID != user.AccountID {
			t.Fatalf("got %s want %s", got.Role, role)
		}
		if mode.Load() == 1 && (got.Allows("jobs.publish") || got.Allows("jobs.write") || got.Allows("projects.sync") || got.Allows("reviews.share")) {
			t.Fatal("offline grant permits cloud or publishing")
		}
	}
	mode.Store(1)
	launch("revoked") // no role cached in the old device record
	invoke("GET", "projects", 403)
	mode.Store(0)
	launch("editor")
	mode.Store(1)
	launch("editor")
	invoke("GET", "projects", 200)
	invoke("PUT", "projects/doc", 200)
	invoke("GET", "deliveries", 200)
	invoke("DELETE", "projects/doc", 403)
	invoke("POST", "deliveries", 403)
	invoke("POST", "deliveries/job/approve", 403)
	invoke("POST", "deliveries/job/confirm", 403)
	invoke("GET", "project-sync/doc", 200)
	invoke("GET", "project-sync/doc/versions", 403)
	invoke("POST", "project-sync/doc", 403)
	invoke("GET", "v1/workspaces", 503)
	for _, bad := range []int32{2, 3, 4, 5} {
		mode.Store(0)
		invoke("GET", "projects", 200)
		mode.Store(bad)
		invoke("GET", "projects", 403)
		invoke("GET", "v1/workspaces", 403)
		mode.Store(1)
		launch("revoked")
		invoke("GET", "projects", 403)
	}

	// Neither manual nor automatic Drive reads should make the backed-up
	// project the last opened draft when the owner's session ends.
	mode.Store(6)
	launch("owner")
	invoke("GET", "projects/active", 200)
	invoke("GET", "projects/archived?purpose=drive-copy", 200)
	invoke("GET", "projects/previous?purpose=drive-copy", 200)
	mode.Store(7)
	invoke("PUT", "projects/active", 200)
	invoke("PUT", "projects/archived", 403)
	invoke("PUT", "projects/previous", 403)
	invoke("GET", "projects/active?purpose=drive-copy", 403)
}
