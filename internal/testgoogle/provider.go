// Package testgoogle supplies an offline OAuth provider to Studio test binaries.
// No production handler accepts fixture identities.
package testgoogle

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"regexp"
	"strings"
	"testing"
)

const (
	ClientID = "fixture.apps.googleusercontent.com"
	Secret   = "fixture-only"
	Callback = "https://studio.example.test/v1/google/callback"
)

var address = regexp.MustCompile("^[a-zA-Z0-9._+-]+@example\\.(test|org|com)$")
var confirmation = regexp.MustCompile("<code>([0-9]{8})</code>")

type provider struct{ next http.RoundTripper }

// Install runs before the first HTTP client is constructed in TestMain.
func Install() { http.DefaultTransport = provider{http.DefaultTransport} }

func (p provider) RoundTrip(r *http.Request) (*http.Response, error) {
	var payload any
	invalid := errors.New("invalid Google fixture")
	switch r.URL.Hostname() {
	case "oauth2.googleapis.com":
		if r.Method != "POST" || r.URL.Path != "/token" || r.ParseForm() != nil ||
			r.Form.Get("client_id") != ClientID || r.Form.Get("client_secret") != Secret ||
			r.Form.Get("redirect_uri") != Callback || r.Form.Get("code_verifier") == "" ||
			r.Form.Get("grant_type") != "authorization_code" || !address.MatchString(r.Form.Get("code")) {
			return nil, invalid
		}
		token := base64.RawURLEncoding.EncodeToString([]byte(r.Form.Get("code")))
		payload = map[string]any{"access_token": token, "token_type": "Bearer", "expires_in": 300, "scope": "openid email"}
	case "openidconnect.googleapis.com":
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		email, err := base64.RawURLEncoding.DecodeString(token)
		if r.Method != "GET" || r.URL.Path != "/v1/userinfo" || !ok || err != nil || !address.Match(email) {
			return nil, invalid
		}
		_, host, _ := strings.Cut(string(email), "@")
		payload = map[string]any{"email_verified": true, "email": string(email), "hd": host, "sub": "fixture-" + token}
	default:
		return p.next.RoundTrip(r)
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(string(raw))), Request: r}, nil
}

// Complete returns only the Studio confirmation displayed by the local callback.
func Complete(t testing.TB, h http.Handler, authURL, email string) string {
	t.Helper()
	u, err := url.Parse(authURL)
	if err != nil || u.Host != "accounts.google.com" || u.Query().Get("state") == "" || u.Query().Get("redirect_uri") != Callback || !address.MatchString(email) {
		t.Fatal("bad fixture sign-in")
	}
	q := url.Values{"code": {email}, "state": {u.Query().Get("state")}}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", Callback+"?"+q.Encode(), nil))
	code := confirmation.FindStringSubmatch(w.Body.String())
	if w.Code != 200 || len(code) != 2 {
		t.Fatalf("fixture callback failed (%d)", w.Code)
	}
	return code[1]
}
