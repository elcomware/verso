//go:build !commercial

package host

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/adapters/accountbridge"
	"github.com/elcomware/verso/internal/adapters/accounts"
	"github.com/elcomware/verso/internal/testsupport/google"
)

func TestMain(m *testing.M) { testgoogle.Install(); os.Exit(m.Run()) }

type testSubscriptions struct{}

func (testSubscriptions) Scope() string { return "test" }
func (testSubscriptions) Sandbox() bool { return true }
func (testSubscriptions) Verify(_ context.Context, email, key string) (accounts.Grant, error) {
	if email != "one@example.org" || key != "customer-key" {
		return accounts.Grant{}, accounts.ErrIneligible
	}
	return accounts.Grant{Tier: "pro", ID: "linked", ExpiresAt: time.Now().Add(time.Hour)}, nil
}
func (testSubscriptions) Refresh(_ context.Context, email, id string) (accounts.Grant, error) {
	if email != "one@example.org" || id != "linked" {
		return accounts.Grant{}, errors.New("bad fixture")
	}
	return accounts.Grant{Tier: "pro", ID: id, ExpiresAt: time.Now().Add(time.Hour)}, nil
}

const generationHeader = "X-Studio-Workspace"

type testDevice struct {
	t          *testing.T
	h          http.Handler
	stop       func()
	generation string
}

func (d *testDevice) call(method, path, body string, status int) string {
	d.t.Helper()
	req := httptest.NewRequest(method, "http://localhost/api/"+path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if d.generation != "" {
		req.Header.Set(generationHeader, d.generation)
	}
	w := httptest.NewRecorder()
	d.h.ServeHTTP(w, req)
	if w.Code != status {
		d.t.Fatalf("%s %s got %d, want %d: %s", method, path, w.Code, status, w.Body)
	}
	if strings.Contains(w.Body.String(), "customer-key") || strings.Contains(w.Body.String(), `"token"`) {
		d.t.Fatal("credential in browser response")
	}
	if status == 200 {
		d.generation = w.Header().Get(generationHeader)
		if d.generation == "" {
			d.t.Fatal("missing workspace header")
		}
	}
	return w.Body.String()
}

func (d *testDevice) login(email string, host http.Handler) string {
	d.t.Helper()
	start := d.call("POST", "account/google/start", `{"mode":"login"}`, 200)
	var auth struct{ URL string }
	if err := json.Unmarshal([]byte(start), &auth); err != nil {
		d.t.Fatal(err)
	}
	code := testgoogle.Complete(d.t, host, auth.URL, email)
	return d.call("POST", "account/google/finish", `{"code":"`+code+`"}`, 200)
}

func TestAccountBridgeAcrossDevicesAndWorkspaces(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	defer db.Close()

	api, err := accounts.New(db, testSubscriptions{})
	if err == nil {
		err = accounts.ConfigureGoogle(api, testgoogle.ClientID, testgoogle.Secret, testgoogle.Callback)
	}
	if err != nil {
		t.Fatal(err)
	}
	authority := httptest.NewServer(api)
	defer authority.Close()
	t.Setenv("STUDIO_ACCOUNT_URL", authority.URL)
	t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", "must-be-ignored")
	t.Setenv("STUDIO_PUBLISHER_ACCOUNT_ID", "")
	t.Setenv("STUDIO_MASTODON_URL", "https://social.example.org/")
	t.Setenv("STUDIO_MASTODON_USER", "studio")
	t.Setenv("STUDIO_MASTODON_TOKEN", "fixture")
	grants := filepath.Join(t.TempDir(), "grants.json")
	t.Setenv("STUDIO_PUBLISH_GRANTS_FILE", grants)
	root := t.TempDir()
	start := func(dir string, store bool) *testDevice {
		t.Helper()
		var h http.Handler
		var stop func()
		var err error
		if store {
			h, stop, err = accountbridge.New(accountbridge.Config{Open: openStudio, Mobile: true, Device: "android", Origin: authority.URL, Directory: dir})
		} else {
			h, stop, err = fixtureHost().studioHandler(dir)
		}
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(stop)
		return &testDevice{t, h, stop, ""}
	}
	desktop := start(root, false)
	desktop.call("GET", "kits", "", 409)
	if !strings.Contains(desktop.call("GET", "billing", "", 200), `"signedIn":false`) {
		t.Fatal("initial workspace")
	}
	guest := desktop.generation
	channelsStatus := routeStatus(omittedPlanner == 0, 200)
	articleStatus := routeStatus(omittedArticles == 0, 200)
	if strings.Contains(desktop.call("GET", "channels", "", channelsStatus), "studio") {
		t.Fatal("guest saw publisher")
	}
	var user struct {
		AccountID string
		Tier      string
	}
	logged := desktop.login("one@example.org", api)
	if err = json.Unmarshal([]byte(logged), &user); err != nil || user.Tier != "free" || user.AccountID == "" {
		t.Fatal("missing verified account")
	}
	desktop.call("PUT", "articles/locked", `{"id":"locked","revision":0,"title":"Locked feature","cms":"manual","blocks":[{"id":"intro","kind":"paragraph","text":"Monday"}]}`, routeStatus(omittedArticles == 0, 403))
	if desktop.generation == guest {
		t.Fatal("old generation still valid")
	}
	stale := *desktop
	stale.generation = guest
	stale.call("PUT", "kits", `{"brand":null,"packs":[]}`, 409)
	stale.call("POST", "account/logout", "{}", 409)
	desktop.call("POST", "billing/activate", `{"key":"wrong"}`, 422)
	if !strings.Contains(desktop.call("POST", "billing/activate", `{"key":"customer-key"}`, 200), `"tier":"pro"`) {
		t.Fatal("activation failed")
	}
	const brand = `{"brand":{"name":"Atelier","ink":"#113355","accent":"#124620","paper":"#ffffff","font":"Inter","logo":""},"packs":[]}`
	desktop.call("PUT", "kits", brand, 200)
	articlePath := "articles/editorial"
	stale.call("GET", "articles", "", routeStatus(omittedArticles == 0, 409))
	desktop.call("PUT", articlePath, `{"id":"editorial","revision":0,"title":"Private feature","cms":"manual","blocks":[{"id":"intro","kind":"paragraph","text":"Monday"}]}`, articleStatus)
	desktop.stop()
	files, _ := filepath.Glob(filepath.Join(root, "accounts", "*", "device-session.json"))
	if len(files) != 1 {
		t.Fatal("private device session missing")
	}
	data, err := os.ReadFile(files[0])
	if err != nil || strings.Contains(string(data), "customer-key") {
		t.Fatal("unexpected session contents")
	}
	t.Setenv("STUDIO_PUBLISHER_ACCOUNT_ID", user.AccountID)
	desktop = start(root, false)
	if !strings.Contains(desktop.call("GET", "billing", "", 200), `"tier":"pro"`) {
		t.Fatal("session did not survive restart")
	}
	if strings.Contains(desktop.call("GET", "channels", "", channelsStatus), "@studio@social.example.org") {
		t.Fatal("publisher ID alone enabled automatic posting")
	}
	const proof = `[{"Channel":"mastodon","Account":"@studio@social.example.org","Subject":"123","Role":"profile","Permissions":["read:accounts","write:media","write:statuses"],"Approved":true,"ExpiresAt":"2099-01-01T00:00:00Z","MediaTypes":["image/jpeg"],"MaxBytes":2000000,"MaxPixels":16000000}]`
	if err := os.WriteFile(grants, []byte(proof), 0600); err != nil {
		t.Fatal(err)
	}
	if omittedPlanner == 0 && !strings.Contains(desktop.call("GET", "channels", "", channelsStatus), "@studio@social.example.org") {
		t.Fatal("owner channel missing")
	}
	phone := start(t.TempDir(), true)
	phone.call("GET", "billing", "", 200)
	if !strings.Contains(phone.login("one@example.org", api), `"tier":"pro"`) {
		t.Fatal("shared subscription unavailable on phone")
	}
	phone.call("POST", "billing/activate", `{"key":"customer-key"}`, 403)
	phone.call("POST", "billing/deactivate", "{}", 403)
	if strings.Contains(phone.call("GET", "kits", "", 200), "Atelier") {
		t.Fatal("local kits leaked across devices")
	}
	desktop.call("POST", "billing/deactivate", "{}", 200)
	if !strings.Contains(phone.call("GET", "billing", "", 200), `"tier":"free"`) {
		t.Fatal("phone kept revoked access")
	}
	desktop.call("POST", "account/logout", "{}", 200)
	if _, err := os.Stat(files[0]); !errors.Is(err, os.ErrNotExist) {
		t.Fatal("session still on disk")
	}
	desktop.login("two@example.org", api)
	desktop.call("GET", articlePath, "", 404)
	if strings.Contains(desktop.call("GET", "articles", "", articleStatus), "Private feature") {
		t.Fatal("another organisation could read article summaries")
	}
	if strings.Contains(desktop.call("GET", "channels", "", channelsStatus), "studio") || strings.Contains(desktop.call("GET", "kits", "", 200), "Atelier") {
		t.Fatal("another workspace saw owner's data")
	}
	desktop.call("POST", "account/logout", "{}", 200)
	desktop.login("one@example.org", api)
	if got := desktop.call("GET", articlePath, "", articleStatus); omittedArticles == 0 && !strings.Contains(got, "Monday") {
		t.Fatal("article missing after account change")
	}
	if !strings.Contains(desktop.call("GET", "kits", "", 200), "Atelier") {
		t.Fatal("owner's library missing")
	}
	if _, err = db.Exec("DELETE FROM sessions"); err != nil {
		t.Fatal(err)
	}
	phone.call("GET", "billing", "", 409)
	phone.generation = ""
	if !strings.Contains(phone.call("GET", "billing", "", 200), `"signedIn":false`) {
		t.Fatal("revoked session survived")
	}
}
