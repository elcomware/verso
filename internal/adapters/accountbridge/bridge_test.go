package accountbridge

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func TestOrigins(t *testing.T) {
	for _, bad := range []string{"", "http://example.org", "https://user@example.org", "ftp://localhost", "https://example.org?token=secret", "https://example.org/#api", "//example.org"} {
		if _, err := endpoint(bad, true); err == nil {
			t.Errorf("accepted %q", bad)
		}
	}
	for _, raw := range []string{"http://localhost:9000", "http://127.0.0.1:8000", "http://[::1]:8080"} {
		if _, err := endpoint(raw, false); err == nil {
			t.Errorf("production accepted %q", raw)
		}
		if _, err := endpoint(raw, true); err != nil {
			t.Error(err)
		}
	}
	if v, err := endpoint("https://accounts.example.org/app/", false); err != nil || v != "https://accounts.example.org/app" {
		t.Fatal("valid account service rejected")
	}
}

func TestSessionFilesBoundToOrigin(t *testing.T) {
	root := t.TempDir()
	a, err := originDir(root, "https://one.example.org")
	if err != nil {
		t.Fatal(err)
	}
	b, err := originDir(root, "https://two.example.org")
	if err != nil {
		t.Fatal(err)
	}
	s := session{strings.Repeat("b", 32), "user@example.org", time.Now().UTC().Add(time.Hour), "token"}
	if err := storeSession(a, s); err != nil {
		t.Fatal(err)
	}
	if read, err := readSession(a); err != nil || s != read {
		t.Fatal("session lost")
	}
	if read, err := readSession(b); err != nil || read.Token != "" {
		t.Fatal("session shared with other origin")
	}
	s.Expiry = time.Now().Add(-time.Second)
	if err := storeSession(a, s); err != nil {
		t.Fatal(err)
	}
	if read, err := readSession(a); err != nil || read.Token != "" {
		t.Fatal("expired session restored")
	}
	if runtime.GOOS != "windows" {
		path := filepath.Join(a, stateFile)
		info, err := os.Stat(path)
		if err != nil || info.Mode().Perm() != 0600 {
			t.Fatal("session file permissions")
		}
		if err := os.Chmod(path, 0644); err != nil {
			t.Fatal(err)
		}
		if _, err := readSession(a); err == nil {
			t.Fatal("read a world-readable session file")
		}
	}
}

func TestRemoteRechecksAndFailClosed(t *testing.T) {
	user := strings.Repeat("c", 32)
	var state atomic.Int32
	auth := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/me" || r.Header.Get("Authorization") != "Bearer private-token" {
			t.Error("wrong request")
			w.WriteHeader(400)
			return
		}
		v := result{Workspace: syncservice.Membership(user, "owner", true), AccountID: user, Email: "a@example.org", SessionExpiry: time.Now().Add(time.Hour), Tier: "pro", Configured: true, Activated: true}
		// Preserve the historical owner decision here. Default publishing
		// is now open, so expiry must be tested against a paid-only policy.
		v.Matrix = plans.Default().Matrix
		for _, tier := range []plans.Tier{plans.Free, plans.Mini, plans.Max} {
			v.Matrix[tier]["publish.automatic"] = 0
		}
		switch state.Load() {
		case 1:
			v.Tier = "free"
		case 2:
			http.Error(w, "private-token", 503)
			return
		case 3:
			v.AccountID = strings.Repeat("b", 32)
		case 4:
			v.Sandbox = true
		case 5:
			past := time.Now().Add(-time.Minute)
			v.Expires = &past
		case 7:
			v.Tier = plans.Mini
		case 8:
			v.Tier = plans.Max
		case 9:
			v.Tier = plans.Ultimate
		case 10:
			v.Tier = "unrecognised"
		case 11:
			v.Workspace = syncservice.Membership(user, "reviewer", true)
		case 12:
			v.Workspace = syncservice.Membership(user, "revoked", true)
		case 13:
			v.Workspace = syncservice.Membership(strings.Repeat("b", 32), "owner", true)
		case 6:
			w.Header().Set("Location", "/v1/untrusted")
			w.WriteHeader(307)
			return
		}
		_ = json.NewEncoder(w).Encode(v)
	}))
	defer auth.Close()
	root := t.TempDir()
	dir, err := originDir(root, auth.URL)
	if err != nil {
		t.Fatal(err)
	}
	s := session{user, "a@example.org", time.Now().Add(time.Hour), "private-token"}
	if err := storeSession(dir, s); err != nil {
		t.Fatal(err)
	}
	var canPost func(context.Context) bool
	open := func(path string, connected bool, access plans.Source, _ projectsync.Remote) (http.Handler, func(), error) {
		canPost = func(ctx context.Context) bool { return access(ctx).Allow("mastodon", true, true) }
		if !connected || filepath.Base(path) != "profile-"+user {
			t.Fatal("wrong profile")
		}
		return http.NotFoundHandler(), func() {}, nil
	}
	h, stop, err := New(Config{Origin: auth.URL, Directory: root, PublisherID: user, Device: "Web", Open: open})
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	if !canPost(t.Context()) {
		t.Fatal("owner has no Pro access")
	}
	for _, tc := range []struct {
		mode    int32
		tier    plans.Tier
		publish bool
	}{{7, plans.Mini, false}, {8, plans.Max, false}, {9, plans.Ultimate, true}, {7, plans.Mini, false}} {
		state.Store(tc.mode)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", "/api/billing", nil))
		var view result
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &view) != nil || view.Tier != tc.tier || canPost(t.Context()) != tc.publish {
			t.Fatalf("wrong entitlement or publishing gate for %s", tc.tier)
		}
	}
	for _, mode := range []int32{1, 2, 3, 5, 6, 10, 11, 12, 13} {
		state.Store(mode)
		if canPost(t.Context()) {
			t.Errorf("used stale or invalid Pro access, mode %d", mode)
		}
	}
	state.Store(2)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", "/api/billing", nil))
	if w.Code != 200 || strings.Contains(w.Body.String(), "private-token") || !strings.Contains(w.Body.String(), `"tier":"free"`) {
		t.Fatal("outage failed to pause Pro safely")
	}
	state.Store(4)
	production := remote{auth.URL, auth.Client(), true}
	if _, code := production.status(t.Context(), s, "me", nil); code != 503 {
		t.Fatal("production accepted sandbox grant")
	}
}

func TestExpiredProfileBootstrapsGuestEvenIfServiceOffline(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.Error("expired account contacted the host")
		w.WriteHeader(401)
	}))
	defer server.Close()
	origin := server.URL
	root := t.TempDir()
	dir, err := originDir(root, origin)
	if err != nil {
		t.Fatal(err)
	}
	saved := session{strings.Repeat("a", 32), "a@example.org", time.Now().Add(time.Hour), "private-token"}
	if err := storeSession(dir, saved); err != nil {
		t.Fatal(err)
	}
	open := func(path string, _ bool, _ plans.Source, _ projectsync.Remote) (http.Handler, func(), error) {
		return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			if path != root {
				t.Error("expired user profile remained open")
			}
			w.WriteHeader(204)
		}), func() {}, nil
	}
	handler, stop, err := New(Config{Origin: origin, Directory: root, Device: "Web", Open: open})
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	b := handler.(*bridge)
	b.active.Expiry = time.Now().Add(-time.Second)
	// A local expiry must short-circuit the network call entirely.
	b.remote.client = nil
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("GET", "/api/billing", nil))
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"signedIn":false`) {
		t.Fatal("expired account remained active")
	}
	if _, err := os.Stat(filepath.Join(dir, stateFile)); !os.IsNotExist(err) {
		t.Fatal("expired session retained")
	}
	r := httptest.NewRequest("GET", "/api/kits", nil)
	r.Header.Set(workspaceHeader, w.Header().Get(workspaceHeader))
	w = httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != 204 {
		t.Fatal("guest bootstrap would reload indefinitely")
	}
}

func TestCheckoutVisibility(t *testing.T) {
	const checkout = "https://checkout.freemius.com/product/27/plan/33/"
	for _, tc := range []struct {
		mobile, commercial bool
		raw                string
		tier               plans.Tier
		want               bool
	}{
		{true, true, checkout, plans.Max, false}, {false, false, checkout, plans.Max, false},
		{false, true, "https://example.org", plans.Max, false}, {false, true, checkout, plans.Max, true},
		{false, true, checkout, "", false}, {false, true, checkout, "invalid", false},
	} {
		b := bridge{config: Config{Mobile: tc.mobile, Commercial: tc.commercial}, active: &workspace{}}
		w := httptest.NewRecorder()
		b.report(w, result{Checkout: tc.raw, CheckoutTier: tc.tier, Configured: true}, "")
		if strings.Contains(w.Body.String(), `"checkout"`) != tc.want || strings.Contains(w.Body.String(), `"checkoutTier":"max"`) != tc.want {
			t.Errorf("checkout visibility failed %+v", tc)
		}
	}
}

func TestEditorLeaseBounds(t *testing.T) {
	now := time.Now()
	s := session{strings.Repeat("a", 32), "editor@example.test", now.Add(time.Hour), "fixture"}
	v := result{AccountID: s.AccountID, Email: s.Email, SessionExpiry: s.Expiry, Configured: true, Activated: true, Tier: plans.Max, Matrix: plans.Default().Matrix, Version: 3, Owner: true}
	var l editorLease
	l.remember(v, now)
	if held := l.offline(s, now); held.Owner || held.Tier != plans.Max || !held.entitled(now) {
		t.Fatal("invalid lease")
	}
	if l.offline(s, now.Add(15*time.Minute)).Activated {
		t.Fatal("stale lease")
	}
	expiry := now.Add(time.Minute)
	v.Expires = &expiry
	l.remember(v, now)
	if l.offline(s, expiry).Activated {
		t.Fatal("past licence expiry")
	}
	v.Activated = false
	l.remember(v, now)
	if l.offline(s, now).Activated {
		t.Fatal("revocation ignored")
	}
}

func TestTierCheckoutVisibility(t *testing.T) {
	s := session{AccountID: strings.Repeat("a", 32), Email: "user@example.org", Token: "token", Expiry: time.Now().Add(time.Hour)}
	const good = "https://checkout.freemius.com/product/22/plan/7/"
	for _, tc := range []struct {
		device                                   string
		mobile, commercial, sandbox, guest, want bool
	}{
		{"Web", false, true, false, false, true}, {"windows", false, true, false, false, true},
		{"linux", false, true, false, false, true}, {"darwin", false, true, false, false, true},
		{"android", false, true, false, false, false}, {"ios", false, true, false, false, false},
		{"Web", true, true, false, false, false}, {"Web", false, false, false, false, false},
		{"Web", false, true, true, false, false}, {"Web", false, true, false, true, false},
	} {
		b := bridge{config: Config{Mobile: tc.mobile, Commercial: tc.commercial, Device: tc.device}, active: &workspace{session: s}}
		if tc.guest {
			b.active.session = session{}
		}
		w := httptest.NewRecorder()
		b.report(w, result{Configured: true, Sandbox: tc.sandbox, Tier: plans.Free, AccountID: s.AccountID, Email: s.Email, SessionExpiry: s.Expiry,
			Checkouts: map[plans.Tier]string{plans.Mini: good, plans.Max: good + "?a=b", plans.Ultimate: "https://example.org", plans.Free: good, plans.LegacyPro: good}}, "")
		body := w.Body.String()
		if strings.Contains(body, `"checkouts":{"mini":"`+good+`"}`) != tc.want || strings.Contains(body, `"checkouts"`) != tc.want {
			t.Fatal(tc)
		}
	}
}
