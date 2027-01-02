package httpapi

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func signedManifest(t *testing.T, private ed25519.PrivateKey, raw string) []byte {
	t.Helper()
	result, err := json.Marshal(map[string]string{
		"payload":   base64.StdEncoding.EncodeToString([]byte(raw)),
		"signature": base64.StdEncoding.EncodeToString(ed25519.Sign(private, []byte(raw))),
	})
	if err != nil {
		t.Fatal(err)
	}
	return result
}

func TestUpdateManifestOnlyAcceptsSignedCurrentStableVersoRelease(t *testing.T) {
	public, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	_, other, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC().Truncate(time.Second)
	manifest := func(product, channel, version string, published, expires time.Time) string {
		return fmt.Sprintf(`{"product":%q,"channel":%q,"version":%q,"publishedAt":%q,"expiresAt":%q}`,
			product, channel, version, published.Format(time.RFC3339), expires.Format(time.RFC3339))
	}
	valid := manifest("Verso", "stable", "3.2.1", now.Add(-time.Hour), now.Add(time.Hour))
	tampered := signedManifest(t, private, valid)
	var envelope map[string]string
	if err := json.Unmarshal(tampered, &envelope); err != nil {
		t.Fatal(err)
	}
	envelope["payload"] = base64.StdEncoding.EncodeToString([]byte(strings.Replace(valid, "3.2.1", "9.0.0", 1)))
	tampered, err = json.Marshal(envelope)
	if err != nil {
		t.Fatal(err)
	}
	cases := map[string][]byte{
		"/release":      signedManifest(t, private, valid),
		"/unsigned":     []byte(valid),
		"/tampered":     tampered,
		"/wrong-key":    signedManifest(t, other, valid),
		"/oversize":     []byte(strings.Repeat(" ", 8193) + valid),
		"/beta":         signedManifest(t, private, manifest("Verso", "beta", "1.0.0", now.Add(-time.Hour), now.Add(time.Hour))),
		"/other":        signedManifest(t, private, manifest("Other", "stable", "1.0.0", now.Add(-time.Hour), now.Add(time.Hour))),
		"/expired":      signedManifest(t, private, manifest("Verso", "stable", "1.0.0", now.Add(-2*time.Hour), now.Add(-time.Hour))),
		"/future":       signedManifest(t, private, manifest("Verso", "stable", "1.0.0", now.Add(time.Hour), now.Add(2*time.Hour))),
		"/long":         signedManifest(t, private, manifest("Verso", "stable", "1.0.0", now, now.Add(91*24*time.Hour))),
		"/duplicate":    signedManifest(t, private, strings.Replace(valid, `"product":"Verso"`, `"product":"Other","product":"Verso"`, 1)),
		"/unknown":      signedManifest(t, private, strings.Replace(valid, `"product":"Verso"`, `"product":"Verso","installer":"unsafe"`, 1)),
		"/leading-zero": signedManifest(t, private, manifest("Verso", "stable", "01.0.0", now.Add(-time.Hour), now.Add(time.Hour))),
	}
	s := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		for _, key := range []string{"Cookie", "Authorization", "X-Studio-Workspace", "Referer"} {
			if r.Header.Get(key) != "" {
				t.Error("private header sent")
			}
		}
		if r.URL.Path == "/redirect" {
			http.Redirect(w, r, "/release", http.StatusFound)
			return
		}
		if content, ok := cases[r.URL.Path]; ok {
			w.Write(content)
			return
		}
		http.NotFound(w, r)
	}))
	defer s.Close()
	c := s.Client()
	c.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	if version, err := releaseVersion(context.Background(), c, s.URL+"/release", public, now); err != nil || version != "3.2.1" {
		t.Fatalf("release %q %v", version, err)
	}
	for path := range cases {
		if path == "/release" {
			continue
		}
		if _, err := releaseVersion(context.Background(), c, s.URL+path, public, now); err == nil {
			t.Errorf("accepted %s", path)
		}
	}
	for _, u := range []string{s.URL + "/redirect", s.URL + "/release?token=x", strings.Replace(s.URL, "https:", "http:", 1)} {
		if _, err := releaseVersion(context.Background(), c, u, public, now); err == nil {
			t.Errorf("accepted %s", u)
		}
	}
}

func TestUnsignedConfiguredSourceDoesNotPassVerification(t *testing.T) {
	requests := 0
	s := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { requests++; t.Error("unconfigured source contacted") }))
	defer s.Close()
	for _, config := range []struct{ source, key string }{{"", ""}, {s.URL, ""}, {s.URL, "not-a-key"}} {
		mux := http.NewServeMux()
		MountUpdates(mux, config.source, config.key)
		for path, code := range map[string]int{"/api/updates": 200, "/api/updates?source=other": 400} {
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
			if w.Code != code || (code == 200 && !strings.Contains(w.Body.String(), `"configured":false`)) {
				t.Fatalf("missing signing authority: %d %s", w.Code, w.Body.String())
			}
		}
	}
	if requests != 0 {
		t.Fatal("unconfigured network request")
	}
}

// Preview has independent operator authority; signed notes are plain data
// covered by the manifest signature, never an installer or a URL directive.
func TestReleaseManifestPreviewChannelAndNotes(t *testing.T) {
	public, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC().Truncate(time.Second)
	manifest := func(channel, version, notes string) []byte {
		raw, err := json.Marshal(map[string]string{"product": "Verso", "channel": channel, "version": version, "publishedAt": now.Add(-time.Minute).Format(time.RFC3339), "expiresAt": now.Add(time.Hour).Format(time.RFC3339), "notes": notes})
		if err != nil {
			t.Fatal(err)
		}
		return signedManifest(t, private, string(raw))
	}
	s := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/preview":
			w.Write(manifest("preview", "1.0.0-beta.2", "Actual signed release notes."))
		case "/stable":
			w.Write(manifest("stable", "1.0.0", "Actual stable notes."))
		case "/bad-version":
			w.Write(manifest("preview", "1.0.0", "Wrong channel version."))
		case "/oversized-notes":
			w.Write(manifest("preview", "1.0.0-beta.2", strings.Repeat("x", 3001)))
		default:
			http.NotFound(w, r)
		}
	}))
	defer s.Close()
	c := s.Client()
	got, err := releaseManifest(context.Background(), c, s.URL+"/preview", public, now, "preview")
	if err != nil || got.Version != "1.0.0-beta.2" || got.Notes != "Actual signed release notes." {
		t.Fatalf("preview %+v %v", got, err)
	}
	if got, err = releaseManifest(context.Background(), c, s.URL+"/stable", public, now, "stable"); err != nil || got.Notes != "Actual stable notes." {
		t.Fatalf("stable %+v %v", got, err)
	}
	for _, p := range []string{"/stable", "/bad-version", "/oversized-notes"} {
		if _, err := releaseManifest(context.Background(), c, s.URL+p, public, now, "preview"); err == nil {
			t.Fatalf("preview accepted %s", p)
		}
	}
	if _, err := releaseManifest(context.Background(), c, s.URL+"/preview", public, now, "stable"); err == nil {
		t.Fatal("stable accepted preview")
	}
}
