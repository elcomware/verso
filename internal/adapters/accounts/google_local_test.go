package accounts

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"regexp"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/adapters/accountbridge"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func TestGoogleLocalBoundary(t *testing.T) {
	f := setup(t)
	configure := func(cb, listen string) error {
		return ConfigureGoogleLocalTest(f.s, gTestID, gTestSecret, cb, listen)
	}
	if configure(GoogleLocalCallback, GoogleLocalListen) == nil {
		t.Fatal("provider accepted")
	}
	f.s.provider = nil
	if ConfigureGoogle(f.s, gTestID, gTestSecret, GoogleLocalCallback) == nil {
		t.Fatal("default accepted HTTP callback")
	}
	for _, cb := range []string{"", gTestCallback, GoogleLocalCallback + "?extra", GoogleLocalCallback + "/", GoogleLocalCallback + "#x", "http://localhost:7892" + googleCallback, "http://127.0.0.1:7893" + googleCallback} {
		if configure(cb, GoogleLocalListen) == nil {
			t.Fatal("non-exact callback accepted")
		}
	}
	if configure(GoogleLocalCallback, "localhost:7892") == nil {
		t.Fatal("non-exact listener accepted")
	}
	if err := configure(GoogleLocalCallback, GoogleLocalListen); err != nil {
		t.Fatal(err)
	}
	check := func(path, host, peer, proxy string) {
		t.Helper()
		r := httptest.NewRequest("POST", path, strings.NewReader("{}"))
		r.Host = host
		r.RemoteAddr = peer
		if proxy != "" {
			r.Header.Set(proxy, "example.org")
		}
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, r)
		if w.Code != 403 {
			t.Errorf("unexpected %d for %s", w.Code, path)
		}
	}
	const peer = "127.0.0.1:61234"
	check(googleCallback, "localhost:7892", peer, "")
	check(googleCallback, GoogleLocalListen, "192.0.2.1:1234", "")
	for _, proxy := range []string{"Forwarded", "X-Forwarded-Host", "X-Forwarded-For"} {
		check(googleCallback, GoogleLocalListen, peer, proxy)
	}
	for _, path := range []string{"/v1/activate", "/v1/deactivate", "/v1/policy", "/v1/freemius/sandbox/123", "/organisations/anything/v1/activate"} {
		check(path, GoogleLocalListen, peer, "")
	}

}

type localTestGoogle struct {
	t         *testing.T
	challenge string
	scope     string
	calls     int
}

func (m *localTestGoogle) RoundTrip(r *http.Request) (*http.Response, error) {
	m.calls++
	var payload any
	switch r.URL.String() {
	case googleToken:
		if r.Method != "POST" || r.ParseForm() != nil || r.Form.Get("redirect_uri") != GoogleLocalCallback || r.Form.Get("code") != "fixture-code" || r.Form.Get("client_secret") != gTestSecret {
			m.t.Fatal("incorrect provider exchange")
		}
		hash := sha256.Sum256([]byte(r.Form.Get("code_verifier")))
		if base64.RawURLEncoding.EncodeToString(hash[:]) != m.challenge {
			m.t.Fatal("missing local PKCE binding")
		}
		payload = map[string]any{"token_type": "Bearer", "access_token": gTestToken, "expires_in": 3600, "scope": m.scope}
	case googleUserInfo:
		if r.Method != "GET" || r.Header.Get("Authorization") != "Bearer "+gTestToken {
			m.t.Fatal("missing access token")
		}
		payload = googleUser{Subject: "local-fixture-identity", Email: "user@example.org", Verified: true, Domain: "example.org"}
	default:
		m.t.Fatal("unexpected external request")
	}
	data, _ := json.Marshal(payload)
	return &http.Response{StatusCode: 200, Header: http.Header{}, Body: io.NopCloser(strings.NewReader(string(data)))}, nil
}

// Real SQLite service and Verso account bridge. Use a random loopback test
// port and model the configured Host so tests never claim the developer port.
// Provider requests are handled in memory.
func TestGoogleLocalAcrossStudioAndAccounts(t *testing.T) {
	if !localTrialBuild {
		// Production and ordinary development builds ignore trial settings.
		t.Setenv("STUDIO_FREEMIUS_SANDBOX", "true")
		t.Setenv("STUDIO_GOOGLE_TEST_PLAN", "mini")
	}
	testGoogleLocalAcrossStudioAndAccounts(t, false)
}

func testGoogleLocalAcrossStudioAndAccounts(t *testing.T, trial bool) {
	f := setup(t)
	if !trial {
		f.setFreeCapability("sync.google", 1)
	}
	f.s.provider = nil
	if err := ConfigureGoogleLocalTest(f.s, gTestID, gTestSecret, GoogleLocalCallback, GoogleLocalListen); err != nil {
		t.Fatal(err)
	}
	mock := &localTestGoogle{t: t, scope: "openid email"}
	f.s.google.client.Transport = mock
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.Host = GoogleLocalListen
		f.s.ServeHTTP(w, r)
	}))
	defer server.Close()
	h, stop, err := accountbridge.New(accountbridge.Config{Origin: server.URL, Directory: t.TempDir(), Device: "Web", Open: func(string, bool, plans.Source, projectsync.Remote) (http.Handler, func(), error) {
		return http.NotFoundHandler(), func() {}, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	gen := ""
	call := func(path, body string, want int) map[string]any {
		t.Helper()
		method := "GET"
		if body != "" {
			method = "POST"
		}
		r := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		r.Header.Set("X-Studio-Workspace", gen)
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		var value map[string]any
		if w.Code != want || json.Unmarshal(w.Body.Bytes(), &value) != nil {
			t.Fatalf("%s returned %d, expected %d", path, w.Code, want)
		}
		for _, secret := range []string{gTestToken, gTestSecret, "requestId", "accessToken", "local-fixture-identity", `"token"`} {
			if strings.Contains(w.Body.String(), secret) {
				t.Fatal("non-public fields exposed to browser")
			}
		}
		if want == 200 {
			gen = w.Header().Get("X-Studio-Workspace")
		}
		return value
	}
	for _, path := range []string{"billing", "account/google/status"} {
		if call(path, "", 200)["googleOnly"] != true {
			t.Fatalf("missing Google-only signal on %s", path)
		}
	}
	start := call("account/google/start", `{"mode":"login"}`, 200)
	u, err := url.Parse(start["url"].(string))
	if err != nil || u.Query().Get("redirect_uri") != GoogleLocalCallback || u.Query().Get("scope") != "openid email" {
		t.Fatal("wrong login redirect or scope")
	}
	mock.challenge = u.Query().Get("code_challenge")
	callback := func(host string, want int) string {
		t.Helper()
		r := httptest.NewRequest("GET", GoogleLocalCallback+"?state="+u.Query().Get("state")+"&code=fixture-code", nil)
		r.Host = host
		r.RemoteAddr = "127.0.0.1:52112"
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, r)
		if w.Code != want || w.Header().Get("Referrer-Policy") != "no-referrer" && want == 200 || strings.Contains(w.Body.String(), gTestSecret) || strings.Contains(w.Body.String(), gTestToken) {
			t.Fatalf("unsafe callback or status %d", w.Code)
		}
		return w.Body.String()
	}
	callback("localhost:7892", 403)
	if mock.calls != 0 {
		t.Fatal("wrong host contacted provider")
	}
	match := regexp.MustCompile(`<code>([0-9]{8})</code>`).FindStringSubmatch(callback(GoogleLocalListen, 200))
	if len(match) != 2 {
		t.Fatal("missing one-time completion code")
	}
	callback(GoogleLocalListen, 400)
	if mock.calls != 2 {
		t.Fatal("callback replay contacted provider")
	}
	done := call("account/google/finish", `{"code":"`+match[1]+`"}`, 200)
	tier := "free"
	if trial {
		tier = "mini"
		if done["activated"] != true || done["expiresAt"] == nil {
			t.Fatal("missing sandbox expiry")
		}
	}
	if done["googleOnly"] != true || done["signedIn"] != true || done["tier"] != tier || done["configured"] != trial || done["sandbox"] != true {
		t.Fatal("wrong local identity or grants")
	}
	if call("billing", "", 200)["googleOnly"] != true || call("account/google/status", "", 200)["drive"] != false {
		t.Fatal("incorrect Google state")
	}
	start = call("account/google/start", `{"mode":"drive"}`, 200)
	u, err = url.Parse(start["url"].(string))
	mock.scope = "openid email " + googleDriveFile
	if err != nil || u.Query().Get("scope") != mock.scope {
		t.Fatal("wrong separate Drive scope")
	}
	mock.challenge = u.Query().Get("code_challenge")
	match = regexp.MustCompile(`<code>([0-9]{8})</code>`).FindStringSubmatch(callback(GoogleLocalListen, 200))
	if len(match) != 2 {
		t.Fatal("missing Drive completion")
	}
	call("account/google/finish", `{"code":"`+match[1]+`"}`, 200)
	if call("account/google/status", "", 200)["drive"] != true {
		t.Fatal("missing separate grant")
	}
	call("account/google/disconnect", "{}", 200)
	if call("account/google/status", "", 200)["drive"] != false {
		t.Fatal("grant was not cleared")
	}
	call("billing/activate", `{"key":"fixture"}`, 403)
	call("billing/deactivate", "{}", 403)
	call("account/logout", "{}", 200)
	if call("billing", "", 200)["signedIn"] != false {
		t.Fatal("sign out failed")
	}
}
