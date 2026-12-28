//go:build !studio_no_google

package nativegoogle

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/mail"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/infrastructure/google/drive"
)

const (
	tokenURL    = "https://oauth2.googleapis.com/token"
	userInfoURL = "https://openidconnect.googleapis.com/v1/userinfo"
)

var (
	accessPattern  = regexp.MustCompile(`^[a-zA-Z0-9._~+/-]+=*$`)
	subjectPattern = regexp.MustCompile(`^[!-~]{1,255}$`)
)

// Do not return provider error bodies, transport errors, request URLs,
// refresh tokens or ID tokens to the application.
func readProvider(c *http.Client, req *http.Request, dst any) error {
	req.Header.Set("Accept", "application/json")
	resp, err := c.Do(req)
	if err != nil {
		return errUnavailable
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return errUnavailable
	}
	const maxSize = 64 << 10
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxSize+1))
	if err != nil || len(data) > maxSize || json.Unmarshal(data, dst) != nil {
		return errUnavailable
	}
	return nil
}

func validScopes(scopes string, wantDrive bool) bool {
	var openid, email, file bool
	for _, s := range strings.Fields(scopes) {
		switch s {
		case "openid":
			openid = true
		case "email", "https://www.googleapis.com/auth/userinfo.email":
			email = true
		case drive.Scope:
			file = true
		default:
			return false
		}
	}
	return openid && email && file == wantDrive
}

func providerClient(transport http.RoundTripper) *http.Client {
	return &http.Client{Timeout: 10 * time.Second, Transport: transport, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
}

// Fixed Google endpoints and PKCE bind the authenticated UserInfo response
// to this attempt. The desktop registration may optionally include its own
// client secret. It is not evidence that the caller is a trusted client.
func exchange(ctx context.Context, transport http.RoundTripper, clientID, secret, redirect, verifier, code string, wantDrive bool) (Identity, error) {
	c := providerClient(transport)
	form := url.Values{
		"client_id": {clientID}, "redirect_uri": {redirect}, "grant_type": {"authorization_code"},
		"code": {code}, "code_verifier": {verifier},
	}
	if secret != "" {
		form.Set("client_secret", secret)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, tokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		return Identity{}, errUnavailable
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	var token struct {
		Access  string `json:"access_token"`
		Kind    string `json:"token_type"`
		Expires int    `json:"expires_in"`
		Scope   string `json:"scope"`
	}
	now := time.Now()
	if readProvider(c, req, &token) != nil || !strings.EqualFold(token.Kind, "Bearer") ||
		token.Expires <= 30 || len(token.Access) > 4096 || !accessPattern.MatchString(token.Access) ||
		!validScopes(token.Scope, wantDrive) {
		return Identity{}, errUnavailable
	}
	expiry := now.Add(time.Duration(min(token.Expires, 3600)-30) * time.Second)
	return profile(ctx, transport, token.Access, wantDrive, expiry)
}

// profile accepts only an access token issued directly by Google to the
// native client. No browser-supplied identity or token is trusted.
func profile(ctx context.Context, transport http.RoundTripper, token string, wantDrive bool, expiry time.Time) (Identity, error) {
	if len(token) > 4096 || !accessPattern.MatchString(token) {
		return Identity{}, errUnavailable
	}
	c := providerClient(transport)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, userInfoURL, nil)
	if err != nil {
		return Identity{}, errUnavailable
	}
	req.Header.Set("Authorization", "Bearer "+token)
	var user struct {
		Subject  string `json:"sub"`
		Email    string `json:"email"`
		Verified bool   `json:"email_verified"`
	}
	if readProvider(c, req, &user) != nil || !subjectPattern.MatchString(user.Subject) || !user.Verified {
		return Identity{}, errUnavailable
	}
	email := strings.ToLower(user.Email)
	addr, err := mail.ParseAddress(email)
	if err != nil || len(email) > 254 || addr.Address != email || addr.Name != "" || strings.ContainsAny(email, " <>\r\n") {
		return Identity{}, errUnavailable
	}
	id := Identity{Subject: user.Subject, Email: email}
	if wantDrive {
		id.ExpiresAt = expiry
		if !id.ExpiresAt.After(time.Now()) {
			return Identity{}, errUnavailable
		}
		id.AccessToken = token
	}
	return id, nil
}
