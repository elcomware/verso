// Package accountbridge keeps device sessions in Go. The editor receives only
// the account's display details and a non-secret workspace generation.
package accountbridge

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

var validID = regexp.MustCompile("^[a-f0-9]{32}$")
var validCode = regexp.MustCompile("^[0-9]{8}$")
var validCheckout = regexp.MustCompile(`^https://checkout\.freemius\.com/product/[1-9][0-9]*/plan/[1-9][0-9]*/$`)

// Only explicitly configured development instances may use loopback HTTP.
func endpoint(raw string, development bool) (string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	invalid := errors.New("configure an HTTPS Verso account origin without credentials, query or fragment")
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" || u.RawPath != "" || strings.Contains(u.Path, "..") {
		return "", invalid
	}
	local := strings.EqualFold(u.Hostname(), "localhost") || net.ParseIP(u.Hostname()).IsLoopback()
	if u.Scheme != "https" && !(development && local && u.Scheme == "http") {
		return "", invalid
	}
	return strings.TrimRight(u.String(), "/"), nil
}

type remote struct {
	origin     string
	client     *http.Client
	commercial bool
}

type result struct {
	GoogleOnly      bool                     `json:"googleOnly,omitempty"`
	GoogleEnabled   bool                     `json:"enabled,omitempty"`
	GoogleLinked    bool                     `json:"linked,omitempty"`
	Drive           bool                     `json:"drive,omitempty"`
	GoogleURL       string                   `json:"url,omitempty"`
	GoogleRequestID string                   `json:"requestId,omitempty"`
	DriveToken      string                   `json:"accessToken,omitempty"`
	GoogleSubject   string                   `json:"subject,omitempty"`
	Workspace       projectsync.Workspace    `json:"workspace"`
	DeviceLimit     int                      `json:"deviceLimit"`
	Sessions        []ports.DeviceSession    `json:"sessions,omitempty"`
	DevicesUsed     int                      `json:"devicesUsed"`
	ProjectSync     bool                     `json:"projectSync"`
	PackIssues      map[string]string        `json:"packIssues,omitempty"`
	Packs           map[string]time.Time     `json:"packs"`
	AnnualMode      bool                     `json:"annualMode"`
	Annual          map[string]plans.Listing `json:"annual"`
	Matrix          plans.Matrix             `json:"matrix"`
	Version         int64                    `json:"policyVersion"`
	Owner           bool                     `json:"planOwner"`
	Token           string                   `json:"token"`
	AccountID       string                   `json:"accountId"`
	Email           string                   `json:"email"`
	Checkouts       map[plans.Tier]string    `json:"checkouts,omitempty"`
	CheckoutTier    plans.Tier               `json:"checkoutTier"`
	Tier            plans.Tier               `json:"tier"`
	Activated       bool                     `json:"activated"`
	Sandbox         bool                     `json:"sandbox"`
	Configured      bool                     `json:"configured"`
	Expires         *time.Time               `json:"expiresAt"`
	SessionExpiry   time.Time                `json:"sessionExpiresAt"`
	Checkout        string                   `json:"checkout"`
	OK              bool                     `json:"ok"`
	// Exact edition references accompany only active pack licences.
	PackReleases map[string]plans.PackRelease `json:"packReleases,omitempty"`
}

func (v result) valid(now time.Time) bool {
	return validID.MatchString(v.AccountID) && strings.TrimSpace(v.Email) != "" && len(v.Email) <= 320 && v.SessionExpiry.After(now) && (v.Tier == plans.Free || v.Tier.Paid())
}

func (v result) entitled(now time.Time) bool {
	return v.valid(now) && v.Configured && v.Activated && v.Tier.Paid() && (v.Expires == nil || v.Expires.After(now))
}

func (r remote) call(ctx context.Context, path, token string, fields map[string]string) (result, int) {
	var empty result
	method := http.MethodGet
	var body io.Reader
	if fields != nil {
		method = http.MethodPost
		raw, _ := json.Marshal(fields)
		body = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, r.origin+"/v1/"+path, body)
	if err != nil {
		return empty, 503
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Cache-Control", "no-store")
	if fields != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	response, err := r.client.Do(req)
	if err != nil {
		return empty, 503
	}
	defer response.Body.Close()
	switch response.StatusCode {
	case 400, 401, 403, 409, 422, 423, 429:
		return empty, response.StatusCode
	case 200, 201, 202:
	default:
		return empty, 503
	}
	// Never relay raw errors, tokens, cookies, or unrecognised identity fields.
	const limit = plans.MaxPolicyBytes + (64 << 10)
	payload, err := io.ReadAll(io.LimitReader(response.Body, limit+1))
	var v result
	if err != nil || len(payload) > limit || json.Unmarshal(payload, &v) != nil {
		return empty, 503
	}
	if r.commercial && v.Sandbox {
		return empty, 503
	}
	return v, 200
}

func (r remote) status(ctx context.Context, s session, path string, fields map[string]string) (result, int) {
	if s.Token == "" || !s.Expiry.After(time.Now()) {
		return result{}, 401
	}
	v, code := r.call(ctx, path, s.Token, fields)
	if code != 200 {
		return result{}, code
	}
	if !v.valid(time.Now()) || v.AccountID != s.AccountID || v.Email != s.Email {
		return result{}, 401
	}
	return v, 200
}
