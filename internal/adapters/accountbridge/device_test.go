package accountbridge

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/elcomware/verso/internal/adapters/articles"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/google/nativegoogle"
	features "github.com/elcomware/verso/internal/infrastructure/release"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

type pendingGoogle struct {
	verified        nativegoogle.Identity
	err             error
	done, cancelled bool
}

func (f *pendingGoogle) Poll() (nativegoogle.Identity, bool, error) {
	return f.verified, f.done, f.err
}
func (f *pendingGoogle) Cancel() { f.cancelled = true }

type installation struct {
	t          *testing.T
	h          http.Handler
	stop       func()
	generation string
}

func (s *installation) call(method, route, body string, want int) string {
	s.t.Helper()
	r := httptest.NewRequest(method, "/api/"+route, strings.NewReader(body))
	r.Header.Set(workspaceHeader, s.generation)
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	s.h.ServeHTTP(w, r)
	got := w.Body.String()
	if w.Code != want || w.Header().Get("Cache-Control") != "no-store" {
		s.t.Fatalf("%s %s: got %d, want %d: %.250s", method, route, w.Code, want, got)
	}
	if strings.Contains(got, "private-subject") || strings.Contains(got, "access-token-value") {
		s.t.Fatal("Google subject or credential in local API response")
	}
	if want == 200 {
		s.generation = w.Header().Get(workspaceHeader)
		if s.generation == "" {
			s.t.Fatal("installation generation missing")
		}
	}
	return got
}

func (s *installation) login() deviceProfile {
	s.t.Helper()
	s.call("POST", "account/google/start", `{"mode":"login"}`, 200)
	previous := s.generation
	got := s.call("POST", "account/google/finish", "{}", 200)
	var report struct {
		LocalGoogle, AccountEnabled, SignedIn, Preview, PlanOwner, ProjectSync bool
		Tier                                                                   string
		LocalProfile                                                           deviceProfile
	}
	if json.Unmarshal([]byte(got), &report) != nil || !report.LocalGoogle || report.AccountEnabled || report.SignedIn ||
		report.Preview || report.PlanOwner || report.ProjectSync || report.Tier != "free" ||
		!validID.MatchString(report.LocalProfile.ID) || s.generation == previous {
		s.t.Fatal("incorrect sign-in report")
	}
	return report.LocalProfile
}

func localTestConfig(t *testing.T, dir string) Config {
	return Config{Directory: dir, Device: "linux", Open: func(path string, connected bool, rules plans.Source, remote projectsync.Remote) (http.Handler, func(), error) {
		if connected || remote != nil {
			t.Fatal("device profile inherited publisher or sync account")
		}
		if path != dir {
			if filepath.Dir(path) != filepath.Join(dir, "google-profiles") || !validID.MatchString(filepath.Base(path)) ||
				rules == nil || rules(t.Context())["publish.automatic"] != 0 {
				t.Fatal("wrong local directory or capabilities")
			}
		}
		if err := os.MkdirAll(path, 0700); err != nil {
			return nil, nil, err
		}
		db, err := sql.Open("sqlite", filepath.Join(path, "studio.db"))
		if err != nil {
			return nil, nil, err
		}
		mux := http.NewServeMux()
		if err := articles.MountPolicy(mux, db, rules); err != nil {
			db.Close()
			return nil, nil, err
		}
		return mux, func() { db.Close() }, nil
	}}
}

func launchDevice(t *testing.T, c Config, begin func(bool) (string, consent, error)) *installation {
	t.Helper()
	h, stop, err := newDevice(c, begin)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(stop)
	device := &installation{t, h, stop, ""}
	device.call("GET", "billing", "", 200)
	return device
}

const accountURLFixture = "https://accounts.google.com/o/oauth2/v2/auth?state=opaque"

func TestDeviceGoogleOfflineRestartAndIsolation(t *testing.T) {
	dir := t.TempDir()
	cfg := localTestConfig(t, dir)
	const email = "manager@example.org"
	const firstSub = "private-subject-A"
	id := nativegoogle.Identity{Subject: firstSub, Email: email}
	begin := func(bool) (string, consent, error) {
		return accountURLFixture, &pendingGoogle{verified: id, done: true}, nil
	}
	d := launchDevice(t, cfg, begin)
	existing := *d
	const guestDraft = `{"id":"draft","cms":"manual","title":"Guest draft","blocks":[]}`
	d.call("PUT", "articles/draft", guestDraft, 200)
	d.call("GET", "drive", "", 403)
	d.call("POST", "account/google/start", `{"mode":"drive"}`, 400)
	first := d.login()
	d.call("POST", "account/google/start", `{"mode":"drive"}`, 403)
	if first.Email != email || first.ID != profileID(firstSub) {
		t.Fatal("profile identity mismatch")
	}
	existing.call("GET", "articles/draft", "", 409)
	existing.call("POST", "account/logout", "{}", 409)
	d.call("GET", "articles/draft", "", 404)
	d.call("PUT", "articles/draft", strings.Replace(guestDraft, "Guest", "Private", 1), 200)
	d.call("POST", "account/google/start", `{"mode":"login"}`, 400)
	d.call("POST", "account/logout", `{"id":"untrusted"}`, 400)
	d.call("GET", "drive", "", 403)
	stale := *d
	d.stop()
	index, err := os.ReadFile(filepath.Join(dir, deviceIndex))
	if err != nil || bytes.Contains(index, []byte(firstSub)) {
		t.Fatal("raw subject reached profile storage", err)
	}
	d = launchDevice(t, cfg, nil) // the Google client is unavailable on this restart
	if got := d.call("GET", "articles/draft", "", 200); !strings.Contains(got, "Private draft") {
		t.Fatal("offline draft lost")
	}
	stale.h = d.h
	stale.call("GET", "articles/draft", "", 409)
	d.call("POST", "account/logout", "{}", 200)
	if got := d.call("GET", "articles/draft", "", 200); !strings.Contains(got, "Guest draft") {
		t.Fatal("guest draft lost")
	}
	d.stop()
	d = launchDevice(t, cfg, begin)
	if got := d.call("GET", "billing", "", 200); strings.Contains(got, email) {
		t.Fatal("restored a signed-out profile")
	}
	id.Subject = "private-subject-B"
	if next := d.login(); next.ID == first.ID {
		t.Fatal("email used for matching")
	}
	d.call("GET", "articles/draft", "", 404)
	d.call("POST", "account/logout", "{}", 200)
	id.Subject, id.Email = firstSub, "updated@example.org"
	if same := d.login(); same.ID != first.ID || same.Email != id.Email {
		t.Fatal("subject did not reopen its original profile")
	}
	d.call("GET", "articles/draft", "", 200)
	tablet := launchDevice(t, localTestConfig(t, t.TempDir()), begin)
	if tablet.login() != (deviceProfile{first.ID, id.Email}) {
		t.Fatal("Drive namespace changed across devices")
	}
	tablet.call("GET", "articles/draft", "", 404)
}

type deniedDrive struct{ calls int }

func (f *deniedDrive) RoundTrip(r *http.Request) (*http.Response, error) {
	f.calls++
	if r.Method != "GET" || r.URL.Host != "www.googleapis.com" || r.Header.Get("Authorization") != "Bearer access-token-value" {
		return nil, errors.New("invalid connection")
	}
	return &http.Response{StatusCode: 403, Header: http.Header{}, Body: io.NopCloser(strings.NewReader("access-token-value"))}, nil
}

func TestDeviceGoogleConsentAndExpiry(t *testing.T) {
	cfg := localTestConfig(t, t.TempDir())
	cfg.Mobile = true
	cfg.Build = plans.Build{"sync.google": {plans.Free}}
	cfg.Device = "android"
	current := &pendingGoogle{verified: nativegoogle.Identity{Subject: "private-subject-123", Email: "member@example.org"}}
	begin := func(bool) (string, consent, error) { return "", current, nil }
	d := launchDevice(t, cfg, begin)
	d.call("POST", "account/google/finish", `{"email":"a@example.org"}`, 400)
	d.call("POST", "account/google/start", `{"mode":"login","email":"a@example.org"}`, 400)
	got := d.call("POST", "account/google/start", `{"mode":"login"}`, 200)
	if !strings.Contains(got, `"native":true`) {
		t.Fatal("mobile should launch its own sheet")
	}
	d.call("POST", "account/google/finish", "{}", 202)
	d.call("POST", "account/google/cancel", "{}", 200)
	if !current.cancelled {
		t.Fatal("pending consent was not closed")
	}
	d.call("POST", "account/google/finish", "{}", 409)
	current.done = true
	current.err = errors.New("private-subject-error")
	d.call("POST", "account/google/start", `{"mode":"login"}`, 200)
	d.call("POST", "account/google/finish", "{}", 401)
	current.err = nil
	d.login()
	current.verified.AccessToken = "access-token-value"
	current.verified.ExpiresAt = time.Now().Add(time.Hour)
	current.verified.Subject = "private-subject-999"
	grant := func(status int) {
		t.Helper()
		d.call("POST", "account/google/start", `{"mode":"drive"}`, 200)
		d.call("POST", "account/google/finish", "{}", status)
	}
	grant(403) // same email, different Google identity
	d.call("GET", "drive", "", 403)
	current.verified.Subject = "private-subject-123"
	current.verified.ExpiresAt = time.Now().Add(-time.Minute)
	grant(403)
	current.verified.ExpiresAt = time.Now().Add(time.Hour)
	grant(200)
	d.call("POST", "account/google/finish", "{}", 409)
	if !strings.Contains(d.call("GET", "account/google/status", "", 200), `"drive":true`) {
		t.Fatal("Drive consent missing")
	}
	mock := &deniedDrive{}
	old := http.DefaultTransport
	http.DefaultTransport = mock
	defer func() { http.DefaultTransport = old }()
	d.call("GET", "drive", "", 403)
	if mock.calls != 1 {
		t.Fatal("unexpected Drive traffic")
	}
	b := d.h.(*bridge)
	b.device.expires = time.Now().Add(-time.Minute)
	d.call("POST", "drive/part", "{}", 403)
	grant(200)
	d.call("POST", "account/google/disconnect", "{}", 200)
	d.call("GET", "drive", "", 403)
	grant(200)
	d.stop()
	d = launchDevice(t, cfg, begin)
	if strings.Contains(d.call("GET", "account/google/status", "", 200), `"drive":true`) {
		t.Fatal("grant survived restart")
	}
	d.call("GET", "drive", "", 403)
	grant(200)
	d.call("POST", "account/logout", "{}", 200)
	d.call("GET", "drive", "", 403)
	if mock.calls != 1 {
		t.Fatal("connected without consent")
	}
}

func TestLocalGoogleOnlyOnInstalledDevice(t *testing.T) {
	t.Setenv("STUDIO_GOOGLE_DESKTOP_CLIENT_ID", "123456-studio.apps.googleusercontent.com")
	t.Setenv("STUDIO_GOOGLE_DESKTOP_CLIENT_SECRET", "")
	dir := t.TempDir()
	p := deviceProfile{ID: profileID("offline"), Email: "offline@example.org"}
	if err := p.store(dir); err != nil {
		t.Fatal(err)
	}
	cfg := localTestConfig(t, dir)
	for _, host := range []string{"Web", "unknown"} {
		web := cfg
		web.Device = host
		web.Open = func(path string, connected bool, rules plans.Source, remote projectsync.Remote) (http.Handler, func(), error) {
			if path != dir || !connected || rules != nil || remote != nil {
				t.Fatal("native profile exposed to web")
			}
			return http.NotFoundHandler(), func() {}, nil
		}
		h, stop, err := Local(web)
		if err != nil {
			t.Fatal(err)
		}
		if b, ok := h.(*bridge); ok && (b.device == nil || !b.device.standalone || b.device.profile.ID != "" || b.device.begin != nil) {
			t.Fatal("native Google login unexpectedly available to host")
		}
		stop()
	}
	h, stop, err := Configurable(cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	d := &installation{t, h, stop, ""}
	if got := d.call("GET", "billing", "", 200); !strings.Contains(got, p.Email) {
		t.Fatal("offline profile missing")
	}
	d.call("POST", "account/server", `{"origin":"https://example.org"}`, 403)
	d.call("POST", "account/register", `{"name":"unknown"}`, 404)
	d.call("POST", "account/login", `{"email":"offline@example.org"}`, 404)
	d.call("POST", "account/logout", "{}", 200)
}

func TestDeviceSwitchFailurePreservesGuest(t *testing.T) {
	dir := t.TempDir()
	cfg := localTestConfig(t, dir)
	flow := &pendingGoogle{verified: nativegoogle.Identity{Subject: "private-subject-123", Email: "a@example.org"}, done: true}
	d := launchDevice(t, cfg, func(bool) (string, consent, error) { return accountURLFixture, flow, nil })
	d.call("PUT", "articles/draft", `{"id":"draft","cms":"manual","title":"Original","blocks":[]}`, 200)
	if err := os.Mkdir(filepath.Join(dir, deviceIndex), 0700); err != nil {
		t.Fatal(err)
	}
	d.call("POST", "account/google/start", `{"mode":"login"}`, 200)
	d.call("POST", "account/google/finish", "{}", 500)
	if got := d.call("GET", "articles/draft", "", 200); !strings.Contains(got, "Original") {
		t.Fatal("guest lost during failed selection")
	}
	if got := d.call("GET", "billing", "", 200); strings.Contains(got, "localProfile") {
		t.Fatal("partially selected profile became active")
	}
}

func TestDeviceGoogleAndDriveReleaseSettings(t *testing.T) {
	read := func(raw string) features.Set {
		t.Helper()
		flags, err := features.Read(fstest.MapFS{"features.json": &fstest.MapFile{Data: []byte(raw)}})
		if err != nil {
			t.Fatal(err)
		}
		return flags
	}
	dir := t.TempDir()
	c := localTestConfig(t, dir)
	c.Features = read(`{"disabled":["drive","teams"]}`)
	flow := &pendingGoogle{verified: nativegoogle.Identity{Subject: "private-subject-123", Email: "member@example.org"}, done: true}
	d := launchDevice(t, c, func(drive bool) (string, consent, error) {
		if drive {
			t.Fatal("disabled Drive consent was started")
		}
		return accountURLFixture, flow, nil
	})
	p := d.login()
	d.call("POST", "account/google/start", `{"mode":"drive"}`, 403)
	d.call("PUT", "articles/draft", `{"id":"draft","cms":"manual","title":"Private","blocks":[]}`, 200)
	d.stop()
	c.Features = read(`{"disabled":["google"]}`)
	h, stop, err := Local(c)
	if err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", "/api/articles/draft", nil))
	stop()
	if w.Code != 404 {
		t.Fatal("private draft exposed without Google")
	}
	if still, err := readDeviceProfile(dir); err != nil || still != p {
		t.Fatal("disabled feature erased local selection")
	}
	c.Features = features.Set{}
	d = launchDevice(t, c, nil)
	d.call("GET", "articles/draft", "", 200)
	d.call("POST", "account/logout", "{}", 200)
	d.call("GET", "articles/draft", "", 404)
}

func TestReleasePreservesAnnualPlanRoutingWhenPacksDisabled(t *testing.T) {
	flags, err := features.Read(fstest.MapFS{"features.json": &fstest.MapFile{Data: []byte(`{"disabled":["packs"]}`)}})
	if err != nil {
		t.Fatal(err)
	}
	s := session{AccountID: strings.Repeat("a", 32), Email: "user@example.org", Token: "fake", Expiry: time.Now().Add(time.Hour)}
	b := bridge{config: Config{Features: flags}, active: &workspace{session: s}}
	w := httptest.NewRecorder()
	b.report(w, result{AccountID: s.AccountID, AnnualMode: true, Packs: map[string]time.Time{"pack.Product pulse": s.Expiry}}, "")
	if !strings.Contains(w.Body.String(), `"annualMode":true`) || strings.Contains(w.Body.String(), `"packs"`) {
		t.Fatal("independent pack setting changed annual subscription routing")
	}
}

func TestDeviceDriveFollowsVerifiedInstallation(t *testing.T) {
	cfg := localTestConfig(t, t.TempDir())
	tier := plans.Free
	cfg.InstallationTier = func(context.Context) plans.Tier { return tier }
	cfg.Open = func(path string, connected bool, rules plans.Source, remote projectsync.Remote) (http.Handler, func(), error) {
		if connected != (path == cfg.Directory) || remote != nil {
			t.Fatal("local profile inherited account access")
		}
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.URL.Path {
			case "/api/billing/activate":
				tier = plans.Mini
			case "/api/billing/deactivate":
				tier = plans.Free
			case "/api/billing":
			default:
				t.Fatal("unexpected direct licence request")
			}
			if rules != nil && (rules(r.Context()).Enabled("sync.google") != tier.Paid() || rules(r.Context()).Enabled("publish.now")) {
				t.Fatal("private profile has wrong permissions")
			}
			reply(w, 200, map[string]any{"tier": tier, "configured": true, "activated": tier.Paid()})
		}), func() {}, nil
	}
	id := nativegoogle.Identity{Subject: "private-subject-123", Email: "member@example.org", AccessToken: "access-token-value", ExpiresAt: time.Now().Add(time.Hour)}
	d := launchDevice(t, cfg, func(bool) (string, consent, error) {
		return accountURLFixture, &pendingGoogle{verified: id, done: true}, nil
	})
	p := d.login()
	const request = `{"mode":"drive"}`
	d.call("POST", "account/google/start", request, 403)
	for _, result := range []string{d.call("POST", "billing/activate", `{"key":"fixture"}`, 200), d.call("GET", "billing", "", 200)} {
		if !strings.Contains(result, `"tier":"mini"`) || !strings.Contains(result, p.Email) || !strings.Contains(result, `"localGoogle":true`) {
			t.Fatal("local identity or licence lost from billing result")
		}
	}
	d.call("POST", "account/google/start", request, 200)
	tier = plans.Free
	d.call("POST", "account/google/finish", "{}", 403)
	tier = plans.Max
	d.call("POST", "account/google/start", request, 200)
	d.call("POST", "account/google/finish", "{}", 200)
	const chunk = `{"op":"upload","key":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","data":"YQ==","offset":0,"total":4}`
	d.call("POST", "drive/part", chunk, 200)
	d.call("POST", "billing/deactivate", "{}", 200)
	d.call("POST", "drive/part", chunk, 403)
	if !strings.Contains(d.call("GET", "account/google/status", "", 200), `"drive":true`) {
		t.Fatal("cannot disconnect after downgrade")
	}
	d.call("POST", "account/google/disconnect", "{}", 200)
	tier = plans.Ultimate
	d.call("POST", "drive/part", chunk, 403)
	d.call("POST", "account/logout", "{}", 200)
	if strings.Contains(d.call("GET", "billing", "", 200), p.Email) {
		t.Fatal("identity retained after sign out")
	}
	cfg.Mobile = true
	if cfg.localTier(t.Context()) != plans.Free {
		t.Fatal("mobile used desktop licence")
	}
}
