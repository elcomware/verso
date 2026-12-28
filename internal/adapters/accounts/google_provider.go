package accounts

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	googleCallback  = "/v1/google/callback"
	googleAuthorize = "https://accounts.google.com/o/oauth2/v2/auth"
	googleToken     = "https://oauth2.googleapis.com/token"
	googleUserInfo  = "https://openidconnect.googleapis.com/v1/userinfo"
	googleDriveFile = "https://www.googleapis.com/auth/drive.file"
)

var (
	errGoogleDisabled = errors.New("google unavailable")
	errGoogleLink     = errors.New("google identity mismatch")
	errGoogleDrive    = errors.New("google drive consent required")
	googleClientID    = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,180}\.apps\.googleusercontent\.com$`)
	googleHost        = regexp.MustCompile(`^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$`)
	googleSubject     = regexp.MustCompile(`^[!-~]{1,255}$`)
	googleAccess      = regexp.MustCompile(`^[a-zA-Z0-9._~+/-]+=*$`)
	googleRequest     = regexp.MustCompile(`^[0-9a-f]{64}$`)
)

type googleAuth struct {
	localTest                        bool
	clientID, secret, callback, host string
	client                           *http.Client
	mu                               sync.Mutex
	pending                          map[string]*googleAttempt // Secret Studio request ID -> one attempt.
	states                           map[string]string         // Public browser state -> secret request ID.
	drive                            map[string]googleGrant    // Digest of the Studio installation session.
	window                           time.Time
	count                            int
}

type googleGrant struct {
	account, subject, token string
	until                   time.Time
}

type googleUser struct {
	Subject  string `json:"sub"`
	Email    string `json:"email"`
	Verified bool   `json:"email_verified"`
	Domain   string `json:"hd"`
}

// ConfigureGoogle runs once at startup. The registered redirect, credentials
// and provider endpoints are never taken from a client or request header.
func ConfigureGoogle(h http.Handler, clientID, secret, callback string) error {
	return configureGoogle(h, clientID, secret, callback, false)
}

func configureGoogle(h http.Handler, clientID, secret, callback string, local bool) error {
	if !local && clientID == "" && secret == "" && callback == "" {
		return nil
	}
	bad := errors.New("configure a Google web client ID, secret and exact HTTPS callback ending in " + googleCallback)
	if local {
		bad = errors.New("configure a Google Web client for " + GoogleLocalCallback)
	}
	s, ok := h.(*service)
	u, err := url.Parse(callback)
	if !ok || s.google != nil || !googleClientID.MatchString(clientID) || secret == "" || len(secret) > 1024 || strings.ContainsAny(secret, " \n\r\t") ||
		err != nil || local && callback != GoogleLocalCallback {
		return bad
	}
	if !local && (len(u.Hostname()) > 253 || !googleHost.MatchString(u.Hostname()) ||
		callback != "https://"+u.Host+googleCallback || strings.HasSuffix(u.Host, ":")) {
		return bad
	}
	if u.Port() != "" {
		n, err := strconv.Atoi(u.Port())
		if err != nil || n < 1 || n > 65535 {
			return bad
		}
	}
	s.google = &googleAuth{
		localTest: local,
		clientID:  clientID, secret: secret, callback: callback, host: u.Host,
		client: &http.Client{
			Timeout:       8 * time.Second,
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
		pending: map[string]*googleAttempt{}, states: map[string]string{}, drive: map[string]googleGrant{},
	}
	return nil
}

func (g *googleAuth) authorization(a *googleAttempt) string {
	challenge := sha256.Sum256([]byte(a.verifier))
	q := url.Values{
		"client_id": {g.clientID}, "redirect_uri": {g.callback}, "response_type": {"code"},
		"scope": {"openid email"}, "state": {a.state}, "access_type": {"online"},
		"code_challenge":        {base64.RawURLEncoding.EncodeToString(challenge[:])},
		"code_challenge_method": {"S256"}, "prompt": {"select_account"},
		"include_granted_scopes": {"false"},
	}
	if a.mode == "drive" {
		q.Set("scope", "openid email "+googleDriveFile)
		q.Set("prompt", "select_account consent")
	}
	return googleAuthorize + "?" + q.Encode()
}

func (g *googleAuth) getJSON(req *http.Request, v any) error {
	req.Header.Set("Accept", "application/json")
	resp, err := g.client.Do(req)
	if err != nil {
		return errGoogleDisabled
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return errGoogleDisabled
	}
	const max = 64 << 10
	data, err := io.ReadAll(io.LimitReader(resp.Body, max+1))
	if err != nil || len(data) > max || json.Unmarshal(data, v) != nil {
		return errGoogleDisabled
	}
	return nil
}

// Resolve identity ONLY via Google's authenticated UserInfo response for
// the token just obtained directly from the code exchange. No ID token,
// browser-supplied identity or browser-supplied access token is accepted.
func (g *googleAuth) exchange(ctx context.Context, a *googleAttempt, code string, now time.Time) (googleUser, googleGrant, error) {
	fail := func() (googleUser, googleGrant, error) { return googleUser{}, googleGrant{}, errGoogleDisabled }
	form := url.Values{
		"code": {code}, "client_id": {g.clientID}, "client_secret": {g.secret}, "redirect_uri": {g.callback},
		"code_verifier": {a.verifier}, "grant_type": {"authorization_code"},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, googleToken, strings.NewReader(form.Encode()))
	if err != nil {
		return fail()
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	var t struct {
		Access  string `json:"access_token"`
		Kind    string `json:"token_type"`
		Expires int    `json:"expires_in"`
		Scope   string `json:"scope"`
	}
	if g.getJSON(req, &t) != nil || !strings.EqualFold(t.Kind, "Bearer") || t.Expires <= 30 || len(t.Access) > 4096 || !googleAccess.MatchString(t.Access) {
		return fail()
	}
	drive := false
	for _, scope := range strings.Fields(t.Scope) {
		switch scope {
		case "openid", "email", "https://www.googleapis.com/auth/userinfo.email":
		case googleDriveFile:
			drive = true
		default:
			return fail()
		}
	}
	if drive != (a.mode == "drive") {
		return fail()
	}
	req, err = http.NewRequestWithContext(ctx, http.MethodGet, googleUserInfo, nil)
	if err != nil {
		return fail()
	}
	req.Header.Set("Authorization", "Bearer "+t.Access)
	var user googleUser
	if g.getJSON(req, &user) != nil || !googleSubject.MatchString(user.Subject) || !user.Verified || canonical(user.Email) == "" {
		return fail()
	}
	user.Email = canonical(user.Email)
	grant := googleGrant{}
	if drive {
		grant = googleGrant{account: a.account, subject: user.Subject, token: t.Access, until: now.Add(time.Duration(min(t.Expires, 3600)-30) * time.Second)}
	}
	return user, grant, nil
}
