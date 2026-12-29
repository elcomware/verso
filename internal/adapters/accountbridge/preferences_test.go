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

func TestPreferenceProxy(t *testing.T) {
	user := session{strings.Repeat("a", 32), "test@example.test", time.Now().Add(time.Hour), "private-session"}
	org := projectsync.Organisation{ID: strings.Repeat("b", 32), Role: "editor", Name: "Studio"}
	prefix := "/organisations/" + org.ID + "/v1/"
	var offline, badScope, overshare, blocked atomic.Bool
	var served atomic.Int32
	const settings = `{"revision":1,"displayName":"Studio","layout":"list","language":"en-GB","zone":"UTC","samples":false,"confirm":true,"sort":"Last edited"}`
	host := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+user.Token {
			t.Error("expected the signed-in member")
		}
		if offline.Load() {
			w.WriteHeader(503)
			return
		}
		switch r.URL.Path {
		case prefix + "workspace":
			grant := syncservice.Team(org, false)
			if blocked.Load() {
				grant = syncservice.Membership(org.ID, "revoked", false)
			}
			_ = json.NewEncoder(w).Encode(result{AccountID: user.AccountID, Email: user.Email, SessionExpiry: user.Expiry, Tier: plans.Free, Workspace: grant})
		case prefix + "preferences":
			served.Add(1)
			if !badScope.Load() {
				w.Header().Set("X-Studio-Organisation", org.ID)
			}
			if overshare.Load() {
				_, _ = w.Write([]byte(strings.Replace(settings, "{", `{"avatar":"unexpected",`, 1)))
				return
			}
			if r.Method == "PUT" {
				w.WriteHeader(409)
			}
			_, _ = w.Write([]byte(settings))
		default:
			t.Errorf("unexpected path %s", r.URL.Path)
		}
	}))
	defer host.Close()
	b := &bridge{remote: remote{host.URL, host.Client(), false}, active: &workspace{session: user, organisation: &org, role: org.Role, generation: "org", transfers: new(atomic.Bool)}}
	call := func(gen, body string, code int) {
		t.Helper()
		method := "GET"
		if body != "" {
			method = "PUT"
		}
		r := httptest.NewRequest(method, "/api/account/preferences", strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set(workspaceHeader, gen)
		w := httptest.NewRecorder()
		b.ServeHTTP(w, r)
		if w.Code != code || strings.Contains(w.Body.String(), user.Token) || strings.Contains(w.Body.String(), "avatar") {
			t.Fatalf("wanted %d got %d %s", code, w.Code, w.Body.String())
		}
		if (code == 200 || code == 409 && gen == "org") && !strings.Contains(w.Body.String(), `"displayName":"Studio"`) {
			t.Fatal("current copy not relayed")
		}
	}
	call("previous", "", 409)
	call("org", `{"avatar":"unexpected"}`, 400)
	offline.Store(true)
	call("org", settings, 503)
	if served.Load() != 0 {
		t.Fatal("outage must not attempt a write")
	}
	offline.Store(false)
	call("org", "", 200)
	call("org", settings, 409)
	badScope.Store(true)
	call("org", "", 503)
	badScope.Store(false)
	overshare.Store(true)
	call("org", "", 503)
	blocked.Store(true)
	call("org", "", 403)
	if served.Load() != 4 {
		t.Fatal("wrong count of host requests")
	}
}
