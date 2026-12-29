package accounts

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"regexp"
	"strings"
	"testing"
	"time"
)

const (
	gTestID       = "studio-fixture.apps.googleusercontent.com"
	gTestCallback = "https://accounts.example.org" + googleCallback
	gTestSecret   = "fixture-account-host-secret"
	gTestToken    = "private-fixture-bearer"
)

type mockGoogle struct {
	*fixture
	user             googleUser
	challenge, scope string
	status           int
	calls            int
}

func newGoogle(t *testing.T) *mockGoogle {
	m := &mockGoogle{fixture: setup(t), user: googleUser{Subject: "identity-1", Email: "example@gmail.com", Verified: true}, status: 200}
	if err := ConfigureGoogle(m.s, gTestID, gTestSecret, gTestCallback); err != nil {
		t.Fatal(err)
	}
	m.s.google.client.Transport = m
	return m
}

func (m *mockGoogle) RoundTrip(r *http.Request) (*http.Response, error) {
	m.calls++
	var payload any
	switch r.URL.String() {
	case googleToken:
		if r.Method != "POST" || r.ParseForm() != nil || r.Form.Get("client_id") != gTestID || r.Form.Get("client_secret") != gTestSecret || r.Form.Get("redirect_uri") != gTestCallback ||
			r.Form.Get("grant_type") != "authorization_code" || r.Form.Get("code") != "fixture-code" {
			m.t.Fatal("invalid code exchange")
		}
		verifier := r.Form.Get("code_verifier")
		sum := sha256.Sum256([]byte(verifier))
		if len(verifier) != 64 || base64.RawURLEncoding.EncodeToString(sum[:]) != m.challenge {
			m.t.Fatal("incorrect PKCE binding")
		}
		payload = map[string]any{"expires_in": 3600, "token_type": "Bearer", "access_token": gTestToken, "scope": m.scope}
	case googleUserInfo:
		if r.Method != "GET" || r.Header.Get("Authorization") != "Bearer "+gTestToken {
			m.t.Fatal("missing provider bearer")
		}
		payload = m.user
	default:
		m.t.Fatal("unexpected external request")
	}
	data, _ := json.Marshal(payload)
	h := http.Header{"Location": {"https://redirect.example.org"}}
	return &http.Response{StatusCode: m.status, Header: h, Body: io.NopCloser(strings.NewReader(string(data)))}, nil
}

func (m *mockGoogle) request(path, token, body string, want int) map[string]any {
	m.t.Helper()
	method := http.MethodPost
	if path == "status" {
		method = http.MethodGet
	}
	req := httptest.NewRequest(method, "/v1/google/"+path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	w := httptest.NewRecorder()
	m.s.ServeHTTP(w, req)
	var out map[string]any
	if w.Code != want || w.Header().Get("Cache-Control") != "no-store" || json.Unmarshal(w.Body.Bytes(), &out) != nil {
		m.t.Fatalf("%s expected %d, got %d", path, want, w.Code)
	}
	if strings.Contains(w.Body.String(), gTestSecret) || path != "drive-token" && strings.Contains(w.Body.String(), gTestToken) {
		m.t.Fatal("provider secret exposed")
	}
	return out
}

func (m *mockGoogle) start(mode, token string) (id, state string) {
	m.t.Helper()
	return m.startDevice(mode, token, "Tablet")
}
func (m *mockGoogle) startDevice(mode, token, device string) (id, state string) {
	m.t.Helper()
	resp := m.request("start", token, fmt.Sprintf(`{"mode":%q,"device":%q}`, mode, device), 200)
	id = resp["requestId"].(string)
	raw := resp["url"].(string)
	u, err := url.Parse(raw)
	if err != nil || !strings.HasPrefix(raw, googleAuthorize+"?") || strings.Contains(raw, id) || !googleRequest.MatchString(id) {
		m.t.Fatal("invalid authorization response")
	}
	q := u.Query()
	m.challenge = q.Get("code_challenge")
	m.scope = q.Get("scope")
	state = q.Get("state")
	expected := "openid email"
	if mode == "drive" {
		expected += " " + googleDriveFile
	}
	if !googleRequest.MatchString(state) || q.Get("redirect_uri") != gTestCallback || q.Get("client_id") != gTestID || q.Get("code_challenge_method") != "S256" ||
		q.Get("access_type") != "online" || q.Get("include_granted_scopes") != "false" || m.scope != expected || strings.Contains(q.Get("prompt"), "consent") != (mode == "drive") {
		m.t.Fatal("request does not match requested consent")
	}
	return id, state
}

func (m *mockGoogle) callback(state string, want int) string {
	m.t.Helper()
	r := httptest.NewRequest("GET", gTestCallback+"?state="+state+"&code=fixture-code", nil)
	w := httptest.NewRecorder()
	m.s.ServeHTTP(w, r)
	body := w.Body.String()
	if w.Code != want || w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Referrer-Policy") != "no-referrer" ||
		strings.Contains(body, gTestToken) || strings.Contains(body, gTestSecret) || strings.Contains(body, "fixture-code") || strings.Contains(body, state) {
		m.t.Fatalf("unsafe or unexpected callback response %d, wanted %d", w.Code, want)
	}
	parts := regexp.MustCompile(`<code>([0-9]{8})</code>`).FindStringSubmatch(body)
	if want != 200 {
		if len(parts) > 0 {
			m.t.Fatal("completion code on failure")
		}
		return ""
	}
	if len(parts) != 2 {
		m.t.Fatal("missing completion code")
	}
	return parts[1]
}
func (m *mockGoogle) finish(token, id, code string, want int) map[string]any {
	m.t.Helper()
	return m.request("finish", token, fmt.Sprintf(`{"requestId":%q,"code":%q}`, id, code), want)
}
func (m *mockGoogle) complete(mode, token string, want int) map[string]any {
	m.t.Helper()
	id, state := m.start(mode, token)
	return m.finish(token, id, m.callback(state, 200), want)
}

func TestGoogleConfiguration(t *testing.T) {
	m := &mockGoogle{fixture: setup(t)}
	if err := ConfigureGoogle(m.s, "", "", ""); err != nil {
		t.Fatal(err)
	}
	if m.request("status", "", "", 200)["enabled"] != false {
		t.Fatal("Google enabled without credentials")
	}
	m.request("start", "", "{}", 503)
	for _, callback := range []string{"", "http://accounts.example.org" + googleCallback, gTestCallback + "?next=any", gTestCallback + "#fragment", "https://user@example.org" + googleCallback, "https://example.org:99999" + googleCallback, "https://example.org/auth"} {
		if err := ConfigureGoogle(m.s, gTestID, gTestSecret, callback); err == nil {
			t.Fatal("accepted invalid callback")
		}
	}
	if ConfigureGoogle(m.s, gTestID, "", gTestCallback) == nil || ConfigureGoogle(m.s, "", gTestSecret, gTestCallback) == nil {
		t.Fatal("accepted partial login configuration")
	}
}

func TestGoogleAccountLifecycle(t *testing.T) {
	m := newGoogle(t)
	if v := m.request("status", "", "", 200); v["enabled"] != true || v["linked"] != false || v["drive"] != false {
		t.Fatal("incorrect guest status")
	}
	id, state := m.start("login", "")
	m.finish("", id, "00000000", 401)
	code := m.callback(state, 200)
	m.callback(state, 400)
	if m.calls != 2 {
		t.Fatal("callback replay contacted provider")
	}
	login := m.finish("", id, code, 200)
	m.finish("", id, code, 401)
	token := login["token"].(string)
	if len(token) != 64 || login["email"] != m.user.Email || login["devicesUsed"] != float64(1) || login["deviceLimit"] != float64(3) {
		t.Fatal("invalid login response")
	}
	if v := m.request("status", token, "", 200); v["linked"] != true || v["drive"] != false {
		t.Fatal("login implied Drive access")
	}
	m.request("drive-token", token, "{}", 403)
	m.user.Email = "changed@example.org"
	next := m.complete("login", "", 200)
	if next["accountId"] != login["accountId"] || next["email"] != login["email"] {
		t.Fatal("lost stable subject or changed billing email")
	}
	third := m.complete("login", "", 200)
	if third["accountId"] != login["accountId"] || third["devicesUsed"] != float64(3) {
		t.Fatal("Google did not share device slots")
	}
	m.complete("login", "", 423)
	m.call("logout", token, "{}", 200)
	m.complete("login", "", 200)
}

// A pre-migration installation may still have an authenticated session
// without a linked Google subject. Only this session may request linking.
func (m *mockGoogle) existingSession(email, device string) status {
	m.t.Helper()
	ctx := m.t.Context()
	tx, err := m.s.db.BeginTx(ctx, nil)
	if err != nil {
		m.t.Fatal(err)
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, "INSERT INTO accounts(id,email) VALUES(?,?)", randomHex(16), email); err != nil {
		m.t.Fatal(err)
	}
	st, err := m.s.createSession(ctx, tx, email, device)
	if err != nil {
		m.t.Fatal(err)
	}
	return st
}

func TestGoogleLinkRequiresMatchingSignedInProof(t *testing.T) {
	m := newGoogle(t)
	a := m.existingSession(m.user.Email, "Desktop")
	m.complete("login", "", 409)
	m.request("start", "", `{"mode":"link","device":"A"}`, 401)
	m.request("start", a.Token, `{"mode":"drive","device":"A"}`, 409)
	b := m.existingSession("other@example.org", "Mobile")
	m.complete("link", b.Token, 409)
	id, state := m.start("link", a.Token)
	code := m.callback(state, 200)
	m.finish("", id, code, 401)
	m.finish(b.Token, id, code, 401)
	linked := m.finish(a.Token, id, code, 200)
	if linked["token"] != nil || linked["accountId"] != a.AccountID {
		t.Fatal("link replaced signed-in session")
	}
	if a.AccountID != m.complete("login", "", 200)["accountId"] {
		t.Fatal("account split on Google sign-in")
	}
	m.user.Email = b.Email
	m.complete("link", b.Token, 409)
	m.user.Subject = "different"
	m.user.Email = a.Email
	m.complete("login", "", 409)
	m.complete("link", a.Token, 409)
	m.user.Email = "fresh@example.org"
	m.complete("login", "", 409)
	m.user.Domain = "example.org"
	m.complete("login", "", 200)
}

func TestGoogleDriveConsentPerSession(t *testing.T) {
	m := newGoogle(t)
	m.setFreeCapability("sync.google", 1)
	token := m.complete("login", "", 200)["token"].(string)
	other := m.complete("login", "", 200)["token"].(string)
	m.request("drive-token", "", "{}", 401)
	id, state := m.start("drive", token)
	code := m.callback(state, 200)
	m.request("drive-token", token, "{}", 403)
	m.finish(other, id, code, 401)
	if m.finish(token, id, code, 200)["token"] != nil {
		t.Fatal("Drive replaced session")
	}
	if v := m.request("drive-token", token, "{}", 200); v["accessToken"] != gTestToken || v["subject"] != m.user.Subject {
		t.Fatal("wrong file grant")
	}
	m.request("drive-token", other, "{}", 403)
	if m.request("status", token, "", 200)["drive"] != true {
		t.Fatal("Drive should be active")
	}
	m.request("drive-disconnect", token, "{}", 200)
	m.request("drive-token", token, "{}", 403)
	m.user.Subject = "different"
	m.complete("drive", token, 403)
	m.user.Subject = "identity-1"
	m.complete("drive", token, 200)
	m.now = m.now.Add(time.Hour)
	m.request("drive-token", token, "{}", 403)
	m.complete("drive", token, 200)
	m.complete("drive", other, 200)
	m.call("logout-others", token, "{}", 200)
	m.request("drive-token", other, "{}", 401)
	m.request("drive-token", token, "{}", 200)
	m.call("logout", token, "{}", 200)
	if len(m.s.google.drive) != 0 {
		t.Fatal("sign out retained Drive credentials")
	}
}

func TestGoogleUnconfirmedOrExpired(t *testing.T) {
	m := newGoogle(t)
	m.setFreeCapability("sync.google", 1)
	m.request("start", "", `{"mode":"login","device":"Tablet","returnTo":"https://example.org"}`, 400)
	m.request("start", "", `{"mode":"login","device":"Tablet","mode":"link"}`, 400)
	_, state := m.start("login", "")
	m.now = m.now.Add(11 * time.Minute)
	m.callback(state, 400)
	if m.calls != 0 {
		t.Fatal("expired state contacted provider")
	}
	id, state := m.start("login", "")
	code := m.callback(state, 200)
	m.now = m.now.Add(5 * time.Minute)
	m.finish("", id, code, 401)
	id, state = m.start("login", "")
	code = m.callback(state, 200)
	wrong := "00000000"
	if wrong == code {
		wrong = "11111111"
	}
	for range 5 {
		m.finish("", id, wrong, 401)
	}
	m.finish("", id, code, 401)
	m.user.Verified = false
	_, state = m.start("login", "")
	m.callback(state, 400)
	m.user.Verified = true
	_, state = m.start("login", "")
	m.scope += " " + googleDriveFile
	m.callback(state, 400)
	_, state = m.start("login", "")
	m.status = 302
	m.callback(state, 400)
	m.status = 200
	token := m.complete("login", "", 200)["token"].(string)
	for _, scope := range []string{"openid email", "openid email https://www.googleapis.com/auth/drive", "openid email " + googleDriveFile + " extra"} {
		_, state = m.start("drive", token)
		m.scope = scope
		m.callback(state, 400)
	}
	m.request("drive-token", token, "{}", 403)
}

func TestGoogleCallbackBoundary(t *testing.T) {
	m := newGoogle(t)
	m.setFreeCapability("sync.google", 1)
	_, state := m.start("login", "")
	for _, target := range []string{
		"https://other.example.org" + googleCallback + "?state=" + state + "&code=fixture",
		gTestCallback + "?state=" + state + "&state=" + state + "&code=fixture",
		gTestCallback + "?state=" + state + "&error=access_denied",
		gTestCallback + "?state=" + state + "&code=fixture-code",
	} {
		w := httptest.NewRecorder()
		m.s.ServeHTTP(w, httptest.NewRequest(http.MethodGet, target, nil))
		if w.Code != 400 {
			t.Fatal("unexpected callback acceptance")
		}
	}
	if m.calls != 0 {
		t.Fatal("invalid or cancelled flow called provider")
	}
	for _, target := range []string{"/v1/google/start", "/v1/google/start?x=1"} {
		r := httptest.NewRequest(http.MethodPost, target, strings.NewReader(`{"mode":"login","device":"Tablet"}`))
		r.Header.Set("Content-Type", "application/json")
		if r.URL.RawQuery == "" {
			r.Header.Set("Origin", "https://other.example.org")
		}
		w := httptest.NewRecorder()
		m.s.ServeHTTP(w, r)
		if w.Code != 400 {
			t.Fatal("browser request accepted on private API")
		}
	}
	token := m.complete("login", "", 200)["token"].(string)
	id, state := m.start("drive", token)
	code := m.callback(state, 200)
	m.request("drive-disconnect", token, "{}", 200)
	m.finish(token, id, code, 401)
	m.request("drive-token", token, "{}", 403)
	_, state = m.start("drive", token)
	m.call("logout", token, "{}", 200)
	m.callback(state, 400)
}

func TestGoogleDriveRequiresConsentAndCurrentPlan(t *testing.T) {
	m := newGoogle(t)
	m.owner = m.user.Email
	token := m.complete("login", "", 200)["token"].(string)
	// Sign-in works before activation. A linked account is insufficient on its own.
	m.request("start", token, `{"mode":"drive","device":"desktop"}`, 403)
	m.call("activate", token, `{"key":"test-purchase"}`, 200)
	m.complete("drive", token, 200)
	m.request("drive-token", token, "{}", 200)
	m.call("deactivate", token, "{}", 200)
	m.request("drive-token", token, "{}", 403)
	m.request("drive-disconnect", token, "{}", 200)
	// A policy update during the Google consent flow must take effect too.
	m.setFreeCapability("sync.google", 1)
	id, state := m.start("drive", token)
	code := m.callback(state, 200)
	m.setFreeCapability("sync.google", 0)
	m.finish(token, id, code, 403)
	m.request("drive-token", token, "{}", 403)
}
