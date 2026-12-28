//go:build !studio_no_google && !android && !ios

package nativegoogle

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/infrastructure/google/drive"
)

const (
	testID   = "123456-studio.apps.googleusercontent.com"
	testUser = `{"sub":"user123","email":"User@Example.org","email_verified":true}`
)

type mockTransport func(*http.Request) (*http.Response, error)

func (m mockTransport) RoundTrip(r *http.Request) (*http.Response, error) { return m(r) }
func fixture(body string) (*http.Response, error) {
	return &http.Response{StatusCode: 200, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(body))}, nil
}
func await(t *testing.T, p *Pending) (Identity, error) {
	t.Helper()
	end := time.Now().Add(3 * time.Second)
	for time.Now().Before(end) {
		id, done, err := p.Poll()
		if done {
			return id, err
		}
		time.Sleep(2 * time.Millisecond)
	}
	t.Fatal("sign-in did not finish")
	return Identity{}, nil
}

func TestPackagedRegistration(t *testing.T) {
	old := clientRegistration
	t.Cleanup(func() { clientRegistration = old })
	t.Setenv(idEnv, "")
	t.Setenv(secretEnv, "")
	clientRegistration = testID
	if Enabled() {
		t.Fatal("explicitly empty override ignored")
	}
	if err := os.Unsetenv(idEnv); err != nil {
		t.Fatal(err)
	}
	if !Enabled() || desktopID() != testID {
		t.Fatal("public build registration not selected")
	}
}

func TestDesktopRegistration(t *testing.T) {
	t.Setenv(idEnv, "")
	t.Setenv(secretEnv, "")
	t.Setenv("STUDIO_ACCOUNTS_GOOGLE_CLIENT_ID", testID)
	t.Setenv("STUDIO_ACCOUNTS_GOOGLE_CLIENT_SECRET", "host-secret")
	if Enabled() {
		t.Fatal("must not inherit account host credentials")
	}
	if _, p, err := Begin(false); err == nil || p != nil {
		t.Fatal("disabled sign-in started")
	}
	t.Setenv(idEnv, testID)
	if !Enabled() {
		t.Fatal("missing optional desktop secret prevented setup")
	}
	for _, bad := range []string{" x", "\n", strings.Repeat("a", 1025)} {
		t.Setenv(secretEnv, bad)
		if Enabled() {
			t.Fatal("invalid registration enabled")
		}
	}
	t.Setenv(secretEnv, "")
	t.Setenv(idEnv, "client.apps.googleusercontent.com.invalid")
	if Enabled() {
		t.Fatal("invalid client ID")
	}
}

func callback(t *testing.T, address, host string, want int) {
	t.Helper()
	req, err := http.NewRequest(http.MethodGet, address, nil)
	if err != nil {
		t.Fatal(err)
	}
	if host != "" {
		req.Host = host
	}
	resp, err := (&http.Client{Timeout: 2 * time.Second}).Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(resp.Body)
	if err != nil || resp.StatusCode != want || resp.Header.Get("Cache-Control") != "no-store" || resp.Header.Get("Referrer-Policy") != "no-referrer" || strings.Contains(string(data), "fake-code") {
		t.Fatalf("unexpected callback status or receipt: %d", resp.StatusCode)
	}
}

func TestDesktopLoopback(t *testing.T) {
	for _, wantDrive := range []bool{false, true} {
		label, scope, secret := "SignIn", "openid email", ""
		if wantDrive {
			label, scope, secret = "Drive", scope+" "+drive.Scope, "desktop-secret"
		}
		t.Run(label, func(t *testing.T) {
			var requests atomic.Int32
			type checkForm struct{ verifier, redirect string }
			form := make(chan checkForm, 1)
			provider := mockTransport(func(r *http.Request) (*http.Response, error) {
				requests.Add(1)
				switch r.URL.String() {
				case tokenURL:
					if r.Method != "POST" || r.ParseForm() != nil || r.PostForm.Get("client_id") != testID || r.PostForm.Get("code") != "4/fake-code" || r.PostForm.Get("grant_type") != "authorization_code" || r.PostForm.Get("client_secret") != secret || r.PostForm.Has("client_secret") != (secret != "") {
						t.Error("unexpected authorization code exchange")
					}
					form <- checkForm{r.PostForm.Get("code_verifier"), r.PostForm.Get("redirect_uri")}
					return fixture(`{"access_token":"drive-token","token_type":"Bearer","expires_in":3600,"scope":"` + strings.Replace(scope, "email", "https://www.googleapis.com/auth/userinfo.email", 1) + `","refresh_token":"discard","id_token":"ignored"}`)
				case userInfoURL:
					if r.Method != "GET" || r.Header.Get("Authorization") != "Bearer drive-token" {
						t.Error("missing Google UserInfo authorization")
					}
					return fixture(testUser)
				default:
					t.Error("unknown provider endpoint")
					return nil, errUnavailable
				}
			})
			address, p, err := begin(testID, secret, wantDrive, provider, time.Minute)
			if err != nil {
				t.Fatal(err)
			}
			defer p.Cancel()
			u, err := url.Parse(address)
			if err != nil || !strings.HasPrefix(address, authorizeURL+"?") || strings.Contains(address, "desktop-secret") {
				t.Fatal("unexpected authorization URL")
			}
			q := u.Query()
			state, redirect := q.Get("state"), q.Get("redirect_uri")
			if !strings.HasPrefix(redirect, "http://127.0.0.1:") || len(state) != 43 || q.Get("scope") != scope || q.Get("response_type") != "code" || q.Get("access_type") != "online" || q.Get("code_challenge_method") != "S256" || q.Has("code_verifier") || q.Has("client_secret") {
				t.Fatal("unexpected OAuth parameters")
			}
			good := redirect + "?state=" + state + "&code=4%2Ffake-code"
			callback(t, good, "invalid.test", 400)
			callback(t, good+"&state="+state, "", 400)
			callback(t, good+"&error=access_denied", "", 400)
			callback(t, good+"&code=other", "", 400)
			callback(t, strings.Replace(good, state, "wrong", 1), "", 400)
			if _, done, err := p.Poll(); err != nil || done || requests.Load() != 0 {
				t.Fatal("invalid callback consumed pending login")
			}
			callback(t, good+"&sub=untrusted&access_token=untrusted&iss=https%3A%2F%2Faccounts.google.com", "", 200)
			id, err := await(t, p)
			if err != nil || id.Subject != "user123" || id.Email != "user@example.org" || requests.Load() != 2 {
				t.Fatalf("incorrect identity: %v", err)
			}
			post := <-form
			sum := sha256.Sum256([]byte(post.verifier))
			if len(post.verifier) != 43 || post.redirect != redirect || q.Get("code_challenge") != base64.RawURLEncoding.EncodeToString(sum[:]) || post.verifier == state {
				t.Fatal("PKCE or loopback mismatch")
			}
			if wantDrive && (id.AccessToken != "drive-token" || !id.ExpiresAt.After(time.Now())) || !wantDrive && (id.AccessToken != "" || !id.ExpiresAt.IsZero()) {
				t.Fatal("grant leaked or missing")
			}
			if b, err := json.Marshal(id); err != nil || string(b) != "{}" {
				t.Fatal("identity can be serialized")
			}
			if replay, done, err := p.Poll(); !done || err == nil || replay != (Identity{}) {
				t.Fatal("consumed identity returned twice")
			}
		})
	}
}

func TestDesktopStops(t *testing.T) {
	noNetwork := mockTransport(func(*http.Request) (*http.Response, error) {
		t.Error("unexpected provider request")
		return nil, errUnavailable
	})
	for _, mode := range []string{"denied", "expired", "cancelled"} {
		t.Run(mode, func(t *testing.T) {
			lifetime := time.Minute
			if mode == "expired" {
				lifetime = 10 * time.Millisecond
			}
			address, p, err := begin(testID, "", false, noNetwork, lifetime)
			if err != nil {
				t.Fatal(err)
			}
			defer p.Cancel()
			u, _ := url.Parse(address)
			q := u.Query()
			switch mode {
			case "denied":
				callback(t, q.Get("redirect_uri")+"?state="+q.Get("state")+"&error=access_denied", "", 200)
			case "cancelled":
				p.Cancel()
			}
			if id, err := await(t, p); err != errCancelled || id != (Identity{}) {
				t.Fatal("sign-in not stopped")
			}
		})
	}
}

func TestDesktopRejectsInvalidProviderResponses(t *testing.T) {
	const token = `{"access_token":"dummy","token_type":"Bearer","expires_in":3600,"scope":"openid email"}`
	for name, tc := range map[string]struct{ token, user string }{
		"unverified":      {token, strings.Replace(testUser, "true", "false", 1)},
		"missingSubject":  {token, strings.Replace(testUser, "user123", "", 1)},
		"invalidAddress":  {token, strings.Replace(testUser, "@", "", 1)},
		"extraScope":      {strings.Replace(token, "email", "email https://www.googleapis.com/auth/drive", 1), testUser},
		"unexpectedDrive": {strings.Replace(token, "email", "email "+drive.Scope, 1), testUser},
		"expired":         {strings.Replace(token, "3600", "-1", 1), testUser},
		"tooLarge":        {strings.Repeat("x", 65537), testUser},
	} {
		t.Run(name, func(t *testing.T) {
			provider := mockTransport(func(r *http.Request) (*http.Response, error) {
				if r.URL.String() == tokenURL {
					return fixture(tc.token)
				}
				return fixture(tc.user)
			})
			if id, err := exchange(t.Context(), provider, testID, "", "http://127.0.0.1:1234/", "test", "code", false); err != errUnavailable || id != (Identity{}) {
				t.Fatal("unexpected grant")
			}
		})
	}
	if validScopes("openid email", true) {
		t.Fatal("Drive requires explicit consent")
	}
}
