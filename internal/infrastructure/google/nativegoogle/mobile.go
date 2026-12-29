//go:build !studio_no_google

package nativegoogle

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/elcomware/verso/internal/infrastructure/google/drive"
)

// Mobile providers open the system UI themselves. Only a native callback can
// claim the pending request. Neither the callback nor a token crosses Wails.
type mobileResult func(context.Context, string, string, string) (Identity, error)

type mobileAttempt struct {
	mu      sync.Mutex
	id      string
	pending *Pending
	resolve mobileResult
}

var onDevice mobileAttempt

func (m *mobileAttempt) start(resolve mobileResult) (string, *Pending, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.pending != nil && m.pending.ctx.Err() == nil {
		return "", nil, errUnavailable
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	p := &Pending{ctx: ctx, cancel: cancel}
	m.id, m.pending, m.resolve = randomURLToken(), p, resolve
	context.AfterFunc(ctx, func() {
		m.mu.Lock()
		if m.pending == p {
			m.id, m.pending, m.resolve = "", nil, nil
		}
		m.mu.Unlock()
		p.Cancel()
	})
	return m.id, p, nil
}

func (m *mobileAttempt) deliver(id, credential, account string) {
	m.mu.Lock()
	p, resolve := m.pending, m.resolve
	if id == "" || id != m.id || p == nil || resolve == nil || p.ctx.Err() != nil {
		m.mu.Unlock()
		return
	}
	m.resolve = nil
	m.mu.Unlock()
	if credential == "" {
		p.Cancel()
		return
	}
	go func() {
		user, err := resolve(p.ctx, id, credential, account)
		p.finish(user, err)
	}()
}

// Android's account selector gives a hint to AuthorizationClient. Only
// Google's authenticated UserInfo response establishes a local identity.
func androidAccount(wantDrive bool, transport http.RoundTripper) mobileResult {
	return func(ctx context.Context, _, token, email string) (Identity, error) {
		// Play services may return a cached token and exposes no expiry time.
		// Limit local reuse. An expired grant still requires fresh consent.
		id, err := profile(ctx, transport, token, wantDrive, time.Now().Add(15*time.Minute))
		if err != nil || email == "" || !strings.EqualFold(id.Email, email) {
			return Identity{}, errUnavailable
		}
		return id, nil
	}
}

func iosAuthorization(clientID, redirect, state, verifier string, wantDrive bool) string {
	challenge := sha256.Sum256([]byte(verifier))
	scopes := "openid email"
	if wantDrive {
		scopes += " " + drive.Scope
	}
	q := url.Values{
		"client_id": {clientID}, "redirect_uri": {redirect}, "state": {state},
		"response_type": {"code"}, "access_type": {"online"}, "scope": {scopes},
		"prompt": {"select_account"}, "include_granted_scopes": {"false"},
		"code_challenge": {base64.RawURLEncoding.EncodeToString(challenge[:])}, "code_challenge_method": {"S256"},
	}
	return authorizeURL + "?" + q.Encode()
}

func iosCode(callback, redirect, state string) (string, error) {
	if len(callback) > 8192 || !strings.HasPrefix(callback, redirect+"?") || strings.Contains(callback, "#") {
		return "", errCancelled
	}
	q, err := url.ParseQuery(strings.TrimPrefix(callback, redirect+"?"))
	code := q.Get("code")
	if err != nil || q.Has("error") || len(q["state"]) != 1 || q.Get("state") != state ||
		(q.Has("iss") && (len(q["iss"]) != 1 || q.Get("iss") != "https://accounts.google.com")) ||
		len(q["code"]) != 1 || len(code) < 1 || len(code) > 4096 || strings.ContainsAny(code, " \r\n\t\x00") {
		return "", errCancelled
	}
	return code, nil
}
