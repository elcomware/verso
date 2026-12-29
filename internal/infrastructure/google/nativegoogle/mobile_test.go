//go:build !studio_no_google && !android && !ios

package nativegoogle

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/infrastructure/google/drive"
)

func TestAndroidVerifiedAccountAndGrant(t *testing.T) {
	for _, wantDrive := range []bool{false, true} {
		var calls atomic.Int32
		transport := mockTransport(func(r *http.Request) (*http.Response, error) {
			calls.Add(1)
			if r.Method != http.MethodGet || r.URL.String() != userInfoURL || r.Header.Get("Authorization") != "Bearer test-token" {
				t.Error("unexpected provider request")
			}
			return fixture(testUser)
		})
		var mobile mobileAttempt
		req, p, err := mobile.start(androidAccount(wantDrive, transport))
		if err != nil || req == "" {
			t.Fatal("start failed")
		}
		if _, _, err := mobile.start(androidAccount(wantDrive, transport)); err == nil {
			t.Fatal("concurrent attempt started")
		}
		mobile.deliver("different-id", "invalid", "untrusted@example.org")
		if _, done, _ := p.Poll(); done {
			t.Fatal("unrelated callback claimed attempt")
		}
		mobile.deliver(req, "test-token", "User@example.org")
		mobile.deliver(req, "duplicate", "untrusted@example.org")
		user, err := await(t, p)
		if err != nil || user.Subject != "user123" || user.Email != "user@example.org" || calls.Load() != 1 {
			t.Fatal("profile not established from verified response")
		}
		if wantDrive {
			if user.AccessToken != "test-token" || !user.ExpiresAt.After(time.Now()) || user.ExpiresAt.After(time.Now().Add(15*time.Minute)) {
				t.Fatal("Drive credential must be short-lived")
			}
		} else if user.AccessToken != "" || !user.ExpiresAt.IsZero() {
			t.Fatal("sign-in retained a bearer token")
		}
		if _, _, err := p.Poll(); err == nil {
			t.Fatal("second consumption accepted")
		}
	}
}

func TestAndroidMismatchedOrCancelled(t *testing.T) {
	transport := mockTransport(func(r *http.Request) (*http.Response, error) { return fixture(testUser) })
	for _, email := range []string{"", "other@example.org"} {
		if id, err := androidAccount(true, transport)(context.Background(), "request", "test-token", email); err == nil || id != (Identity{}) {
			t.Fatal("wrong account accepted")
		}
	}
	var m mobileAttempt
	req, first, _ := m.start(androidAccount(false, transport))
	first.Cancel()
	next, p, err := m.start(androidAccount(false, transport))
	if err != nil || req == next {
		t.Fatal("request not replaced")
	}
	m.deliver(req, "test-token", "user@example.org")
	if _, done, _ := p.Poll(); done {
		t.Fatal("late response affected new session")
	}
	m.deliver(next, "", "")
	if id, done, err := p.Poll(); !done || err == nil || id != (Identity{}) {
		t.Fatal("denial did not cancel")
	}
}

func TestIOSAppCallbackAndPKCE(t *testing.T) {
	const redirect = "com.googleusercontent.apps.123456-studio:/oauthredirect"
	state, verifier := randomURLToken(), randomURLToken()
	challenge := sha256.Sum256([]byte(verifier))
	for _, wantDrive := range []bool{false, true} {
		raw := iosAuthorization(testID, redirect, state, verifier, wantDrive)
		u, err := url.Parse(raw)
		if err != nil || !strings.HasPrefix(raw, authorizeURL+"?") || strings.Contains(raw, verifier) || strings.Contains(raw, "client_secret") {
			t.Fatal("wrong authorization url")
		}
		q := u.Query()
		scope := "openid email"
		if wantDrive {
			scope += " " + drive.Scope
		}
		if q.Get("scope") != scope || q.Get("redirect_uri") != redirect || q.Get("state") != state || q.Get("code_challenge_method") != "S256" || q.Get("code_challenge") != base64.RawURLEncoding.EncodeToString(challenge[:]) {
			t.Fatal("authorization lost redirect, scope or PKCE")
		}
	}
	good := redirect + "?state=" + state + "&code=example%2Fcode"
	if code, err := iosCode(good, redirect, state); err != nil || code != "example/code" {
		t.Fatal("valid callback rejected")
	}
	for _, bad := range []string{
		good + "&code=again", good + "&state=again", good + "#fragment", good + "&error=denied", good + "&iss=other",
		strings.Replace(good, state, "different", 1), strings.Replace(good, "oauthredirect", "unrelated", 1),
		strings.Replace(good, redirect, "https://example.org/", 1),
	} {
		if _, err := iosCode(bad, redirect, state); err == nil {
			t.Fatal("bad callback accepted")
		}
	}
}
