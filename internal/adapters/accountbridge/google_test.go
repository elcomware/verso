package accountbridge

import (
	"bytes"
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

func TestGoogleProofStaysOnInitiatingInstallation(t *testing.T) {
	proof := strings.Repeat("f", 64)
	person := strings.Repeat("a", 32)
	var redirect, offline, removed atomic.Bool
	var driveRequests atomic.Int32
	host := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		in := map[string]string{}
		if r.Method == "POST" {
			if json.NewDecoder(r.Body).Decode(&in) != nil {
				t.Error("expected JSON")
			}
		}
		logged := r.Header.Get("Authorization") == "Bearer test-studio-session"
		v := result{AccountID: person, Email: "owner@example.test", SessionExpiry: time.Now().Add(time.Hour), Tier: plans.Free, Workspace: syncservice.Membership(person, "owner", false)}
		switch r.URL.Path {
		case "/v1/free":
		case "/v1/workspace":
			if !logged {
				t.Error("no session")
			}
			if offline.Load() {
				w.WriteHeader(503)
				return
			}
			if removed.Load() {
				v.Workspace = syncservice.Membership(person, "editor", true)
			}
		case "/v1/google/status":
			v.GoogleEnabled = true
			v.GoogleLinked = logged
			v.Drive = logged
			v.DriveToken = "never-echo-this"
		case "/v1/google/start":
			if in["device"] != "local" || (in["mode"] == "login") == logged {
				t.Error("incorrect mode")
			}
			v.GoogleRequestID = proof
			v.GoogleURL = "https://accounts.google.com/o/oauth2/v2/auth?state=public"
			if redirect.Load() {
				v.GoogleURL = "https://example.test/o/oauth2/v2/auth?state=wrong"
			}
		case "/v1/google/finish":
			if len(in) != 2 || in["code"] != "12345678" || in["requestId"] != proof {
				t.Error("wrong proof")
			}
			v.Token = "test-studio-session"
		case "/v1/google/drive-token":
			driveRequests.Add(1)
			// No credential is available. This fixture never calls Google.
			w.WriteHeader(403)
			return
		case "/v1/google/drive-disconnect":
			if !logged {
				t.Error("guest disconnect")
			}
			v.OK = true
		default:
			t.Errorf("unexpected route %s", r.URL.Path)
			w.WriteHeader(404)
			return
		}
		_ = json.NewEncoder(w).Encode(v)
	}))
	defer host.Close()
	h, stop, err := New(Config{Origin: host.URL, Directory: t.TempDir(), Device: "local", Open: func(string, bool, plans.Source, projectsync.Remote) (http.Handler, func(), error) {
		return http.NotFoundHandler(), func() {}, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	invoke := func(gen, route, body string, want int) (string, string) {
		t.Helper()
		m := "GET"
		if body != "" {
			m = "POST"
		}
		r := httptest.NewRequest(m, "/api/"+route, strings.NewReader(body))
		r.Header.Set(workspaceHeader, gen)
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		s := w.Body.String()
		if w.Code != want || strings.Contains(s, proof) || strings.Contains(s, "test-studio-session") || strings.Contains(s, "never-echo-this") {
			t.Fatalf("unexpected %s response %d wanted %d", route, w.Code, want)
		}
		return w.Header().Get(workspaceHeader), s
	}
	gen, _ := invoke("", "billing", "", 200)
	const google = "account/google/"
	const code = `{"code":"12345678"}`
	invoke(gen, google+"status", "", 200)
	invoke(gen, "drive", "", 401)
	invoke(gen, google+"finish", code, 400)
	invoke(gen, google+"start", `{"mode":"drive"}`, 400)
	redirect.Store(true)
	invoke(gen, google+"start", `{"mode":"login"}`, 503)
	redirect.Store(false)
	invoke(gen, google+"start", `{"mode":"login"}`, 200)
	invoke(gen, google+"cancel", `{"unexpected":"value"}`, 400)
	invoke(gen, google+"cancel", "{}", 200)
	invoke(gen, google+"finish", code, 400)
	invoke(gen, google+"start", `{"mode":"login"}`, 200)
	h.(*bridge).active.google.expires = time.Now().Add(-time.Minute)
	invoke(gen, google+"finish", code, 410)
	invoke(gen, google+"finish", code, 400)
	invoke(gen, google+"start", `{"mode":"login"}`, 200)
	invoke(gen, google+"finish", `{"code":"12345678","requestId":"outside"}`, 400)
	next, s := invoke(gen, google+"finish", code, 200)
	if gen == next || !strings.Contains(s, `"signedIn":true`) {
		t.Fatal("did not open profile")
	}
	invoke(gen, "drive", "", 409)
	invoke(next, google+"finish", code, 400)
	invoke(next, google+"status", "", 200)
	invoke(next, google+"drive-token", "{}", 404)
	invoke(next, google+"start", `{"mode":"drive"}`, 200)
	invoke(next, google+"finish", code, 200)
	invoke(next, "drive?workspace=other", "", 400)
	invoke(next, "drive/rename", `{"id":"a","parent":"b"}`, 400)
	invoke(next, "drive", "", 403)
	removed.Store(true)
	invoke(next, "drive", "", 403)
	offline.Store(true)
	invoke(next, "drive", "", 503)
	if driveRequests.Load() != 1 {
		t.Fatal("Drive used without current owner approval")
	}
	invoke(next, google+"disconnect", "{}", 200)
}

func TestDrivePartsAreBoundedAndSequential(t *testing.T) {
	var x driveTransfer
	data := bytes.Repeat([]byte{0, 0xff, 0x1b}, 50000)
	a := partRequest{Key: "first", Data: data, Total: 2 * len(data)}
	if !x.append(a) || x.append(a) {
		t.Fatal("did not reject duplicate offset")
	}
	b := a
	b.Offset = len(data)
	b.Key = "second"
	if x.append(b) {
		t.Fatal("mixed transfers")
	}
	b.Key = a.Key
	if !x.append(b) || !bytes.Equal(x.content, append(bytes.Clone(data), data...)) {
		t.Fatal("binary corruption")
	}
	x.stop()
	a.Total = 49 << 20
	if x.append(a) || len(x.content) != 0 {
		t.Fatal("accepted oversized file")
	}
}

func TestLocalWebPersonalDriveSurvivesTrialRestart(t *testing.T) {
	const trial = "http://127.0.0.1:7892"
	grant := result{GoogleOnly: true, GoogleSubject: "first-verified-identity"}
	native := profileID(grant.GoogleSubject)
	a := workspace{session: session{AccountID: strings.Repeat("a", 32)}}
	check := func(origin string, v result, wantOwner, wantSpace string) {
		t.Helper()
		if owner, space := a.driveIDs(origin, v); owner != wantOwner || space != wantSpace {
			t.Fatal("incorrect Drive ownership boundary")
		}
	}
	check(trial, grant, native, native)
	a.AccountID = strings.Repeat("b", 32)
	check(trial, grant, native, native)
	other := result{GoogleOnly: true, GoogleSubject: "second-verified-identity"}
	if profileID(other.GoogleSubject) == native {
		t.Fatal("different identities share a profile")
	}
	check(trial, other, profileID(other.GoogleSubject), profileID(other.GoogleSubject))
	check(trial, result{GoogleSubject: grant.GoogleSubject}, a.AccountID, a.AccountID)
	check("https://accounts.example.test", grant, a.AccountID, a.AccountID)
	a.organisation = &projectsync.Organisation{ID: strings.Repeat("c", 32)}
	check(trial, grant, a.AccountID, a.organisation.ID)
}
