package accountbridge

import (
	"encoding/json"
	"errors"
	"net/http"
	"path/filepath"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/features"
	"github.com/elcomware/social-studio/internal/nativegoogle"
	"github.com/elcomware/social-studio/internal/plans"
	"github.com/elcomware/social-studio/internal/projectsync"
)

const localAPI = "account/local-spaces"

func (s *installation) client(name string) string {
	s.t.Helper()
	got := s.call("POST", localAPI+"/create", `{"name":"`+name+`","locale":"en","zone":"Africa/Lome"}`, 200)
	var directory projectsync.Directory
	if json.Unmarshal([]byte(got), &directory) != nil || !validID.MatchString(directory.Created) {
		s.t.Fatal("client missing from directory", got)
	}
	return directory.Created
}

func (s *installation) switchTo(id string, want int) {
	s.t.Helper()
	s.call("POST", localAPI+"/switch", `{"id":"`+id+`"}`, want)
}

func TestLocalOrganisationsAcrossProfiles(t *testing.T) {
	dir := t.TempDir()
	var failOpen string
	cfg := Config{Directory: dir, Device: "android", Open: func(path string, connections bool, rules plans.Source, remote projectsync.Remote) (http.Handler, func(), error) {
		if filepath.Base(path) == failOpen {
			return nil, nil, errors.New("client store unavailable")
		}
		if connections || remote != nil {
			t.Fatal("local workspace inherited a connection")
		}
		if strings.Contains(path, "google-profiles") && (rules == nil || rules(t.Context())["publish.automatic"] != 0) {
			t.Fatal("linked profile lost its plan rules")
		}
		return localTestConfig(t, path).Open(path, false, rules, remote)
	}}
	subject := "private-subject-A"
	begin := func(bool) (string, consent, error) {
		return accountURLFixture, &pendingGoogle{verified: nativegoogle.Identity{Subject: subject, Email: "one@example.org"}, done: true}, nil
	}
	d := launchDevice(t, cfg, begin)
	const draft = `{"id":"draft","cms":"manual","title":"Guest draft","blocks":[]}`
	d.call("PUT", "articles/draft", draft, 200)
	first, second := d.client("École + Média"), d.client("Agence")
	d.call("POST", localAPI+"/create", `{"name":"Agence","locale":"fr","zone":"UTC"}`, 409)
	for _, body := range []string{`{"name":"invalid","locale":"fr","zone":"Local"}`, `{"name":"invalid","locale":"fr","zone":"UTC","role":"owner"}`, `{"name":"invalid","locale":"foo","zone":"UTC"}`} {
		d.call("POST", localAPI+"/create", body, 400)
	}
	d.switchTo("../other", 400)
	stale := *d
	d.switchTo(first, 200)
	stale.call("PUT", "articles/draft", draft, 409)
	stale.call("GET", localAPI, "", 409)
	d.call("GET", "articles/draft", "", 404)
	d.call("PUT", "articles/draft", strings.Replace(draft, "Guest", "École", 1), 200)
	failOpen = second
	d.switchTo(second, 500)
	if !strings.Contains(d.call("GET", "articles/draft", "", 200), "École draft") {
		t.Fatal("failed switch displaced client data")
	}
	failOpen = ""
	d.switchTo(second, 200)
	d.call("GET", "articles/draft", "", 404)
	d.call("POST", localAPI+"/update", `{"id":"`+first+`","name":"École","locale":"fr","zone":"UTC"}`, 200)
	d.switchTo(first, 200)
	d.stop()
	d = launchDevice(t, cfg, begin)
	if !strings.Contains(d.call("GET", "articles/draft", "", 200), "École draft") {
		t.Fatal("did not restore active organisation")
	}
	d.login()
	d.switchTo(first, 403)
	if strings.Contains(d.call("GET", localAPI, "", 200), "École") {
		t.Fatal("guest directory visible after sign-in")
	}
	googleClient := d.client("École")
	d.switchTo(googleClient, 200)
	d.call("GET", "articles/draft", "", 404)
	d.call("PUT", "articles/draft", strings.Replace(draft, "Guest", "Linked", 1), 200)
	d.call("POST", "account/logout", "{}", 200)
	if !strings.Contains(d.call("GET", "articles/draft", "", 200), "École draft") {
		t.Fatal("guest client not restored")
	}
	d.switchTo(personal, 200)
	if !strings.Contains(d.call("GET", "articles/draft", "", 200), "Guest draft") {
		t.Fatal("original guest work lost")
	}
	subject = "private-subject-B"
	d.login()
	d.switchTo(googleClient, 403)
	if strings.Contains(d.call("GET", localAPI, "", 200), "École") {
		t.Fatal("other linked directory visible")
	}
	d.call("POST", "account/logout", "{}", 200)
	subject = "private-subject-A"
	d.login()
	if !strings.Contains(d.call("GET", "articles/draft", "", 200), "Linked draft") {
		t.Fatal("linked client not restored")
	}
}

func TestStandaloneLocalSpacesNeedTeamsFeature(t *testing.T) {
	cfg := localTestConfig(t, t.TempDir())
	cfg.Features = cfg.Features.Without(features.Teams)
	h, stop, err := Standalone(cfg, false)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	if _, ok := h.(*bridge); ok {
		t.Fatal("disabled workspace management still available")
	}
}
