package accounts

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/mail"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

var otp = regexp.MustCompile(`^[0-9]{8}$`)

func canonical(raw string) string {
	email := strings.ToLower(strings.TrimSpace(raw))
	a, err := mail.ParseAddress(email)
	if err != nil || len(email) > 254 || a.Address != email || a.Name != "" || strings.ContainsAny(email, " <>\r\n") {
		return ""
	}
	return email
}

// Accept only flat objects with exactly the named string fields. Reject
// duplicates, trailing values and unknown properties before any side effect.
func fields(w http.ResponseWriter, r *http.Request, names ...string) (map[string]string, bool) {
	kind, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || kind != "application/json" || r.Header.Get("Content-Encoding") != "" {
		return nil, false
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 4096))
	if err != nil || !utf8.Valid(raw) {
		return nil, false
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	if t, e := dec.Token(); e != nil || t != json.Delim('{') {
		return nil, false
	}
	values := make(map[string]string)
	for dec.More() {
		k, err := dec.Token()
		key, ok := k.(string)
		if err != nil || !ok || !slices.Contains(names, key) {
			return nil, false
		}
		if _, exists := values[key]; exists {
			return nil, false
		}
		v, err := dec.Token()
		value, ok := v.(string)
		if err != nil || !ok || strings.IndexFunc(value, unicode.IsControl) >= 0 {
			return nil, false
		}
		values[key] = strings.TrimSpace(value)
	}
	if t, e := dec.Token(); e != nil || t != json.Delim('}') || len(values) != len(names) || dec.Decode(new(any)) != io.EOF {
		return nil, false
	}
	return values, true
}

func (s *service) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	fail := func(code int, message string) {
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(map[string]string{"error": message})
	}
	reply := func(v any, err error) {
		switch {
		case err == nil:
			_ = json.NewEncoder(w).Encode(v)
		case errors.Is(err, errGoogleDisabled):
			fail(503, "Google sign-in is unavailable on this account host.")
		case errors.Is(err, errGoogleLink):
			fail(409, "Check the linked Google identity. If needed, sign in with your email code first, then link Google.")
		case errors.Is(err, errGoogleDrive):
			fail(403, "Approve Google Drive access with your linked Google account on this device.")
		case errors.Is(err, errSlots):
			fail(423, "All device slots are in use. Sign out on another device and request a new code.")
		case errors.Is(err, errLimit):
			fail(429, "Please wait before requesting another code.")
		case errors.Is(err, errCode):
			fail(401, "That code is invalid or expired.")
		case errors.Is(err, errSession):
			fail(401, "Sign in again.")
		case errors.Is(err, ErrIneligible):
			fail(422, "Check the licence key, billing email and plan.")
		case errors.Is(err, errConflict):
			fail(409, "Resolve the existing subscription link before switching.")
		case errors.Is(err, errDisabled):
			fail(503, "Subscription linking is unavailable.")
		case errors.Is(err, errProvider):
			fail(503, "Could not verify your subscription. Retry shortly.")
		case errors.Is(err, errMail):
			fail(503, "Could not deliver a sign-in code. Retry shortly.")
		default:
			fail(500, "Cannot access your account at the moment.")
		}
	}
	if s.googleOnly() && !localGoogleRequest(r) {
		fail(403, "Unavailable in local Google test mode.")
		return
	}
	invalid := func() { fail(400, "Check the request fields.") }
	ctx := r.Context()
	if r.Method == http.MethodGet && r.URL.Path == googleCallback {
		s.googleCallback(w, r)
		return
	}
	if r.URL.RawQuery != "" || r.Header.Get("Origin") != "" {
		invalid()
		return
	}
	if strings.HasPrefix(r.URL.Path, "/v1/google/") {
		s.googleAPI(w, r, reply, fail)
		return
	}
	// An explicit organisation route fails closed on older personal-only hosts.
	if tail, scoped := strings.CutPrefix(r.URL.Path, "/organisations/"); scoped {
		team, rest, ok := strings.Cut(tail, "/")
		if !ok || !validTeamID(team) || r.URL.RawPath != "" || (rest != "v1/me" && rest != "v1/workspace" && rest != "v1/preferences" && rest != "v1/projects" && !strings.HasPrefix(rest, "v1/projects/") && rest != "v1/reviews" && !strings.HasPrefix(rest, "v1/reviews/") && rest != "v1/activate" && rest != "v1/deactivate") {
			invalid()
			return
		}
		ctx = context.WithValue(ctx, teamContext{}, team)
		r = r.Clone(ctx)
		r.URL.Path = "/" + rest
		w.Header().Set("X-Studio-Organisation", team)
	}
	if product, ok := strings.CutPrefix(r.URL.Path, sandboxEventPrefix); ok && r.Method == http.MethodPost {
		w.WriteHeader(s.sandboxEvent(w, r, product))
		return
	}
	directoryRoute := r.URL.Path == "/v1/organisations" || strings.HasPrefix(r.URL.Path, "/v1/organisations/")
	projectRoute := r.URL.Path == "/v1/projects" || strings.HasPrefix(r.URL.Path, "/v1/projects/")
	reviewRoute := r.URL.Path == "/v1/reviews" || strings.HasPrefix(r.URL.Path, "/v1/reviews/")
	route := r.Method + " " + r.URL.Path
	switch route {
	case "POST /v1/auth/request":
		v, ok := fields(w, r, "email")
		if !ok || canonical(v["email"]) == "" {
			invalid()
			return
		}
		reply(map[string]bool{"sent": true}, s.issue(ctx, canonical(v["email"])))
		return
	case "POST /v1/auth/verify":
		v, ok := fields(w, r, "email", "code", "device")
		if !ok || canonical(v["email"]) == "" || !otp.MatchString(v["code"]) || v["device"] == "" || utf8.RuneCountInString(v["device"]) > 80 {
			invalid()
			return
		}
		reply(s.login(ctx, canonical(v["email"]), v["code"], v["device"]))
		return
	case "GET /v1/free":
		p, v, err := s.snapshot(ctx, 0)
		reply(map[string]any{"googleOnly": s.googleOnly(), "sandbox": s.googleOnly(), "matrix": p.Matrix, "policyVersion": v, "tier": "free", "projectSync": s.projectSync, "deviceLimit": s.deviceLimit}, err)
		return
	case "GET /v1/preferences", "PUT /v1/preferences", "GET /v1/workspace", "GET /v1/collection", "GET /v1/legacy-marks", "GET /v1/policy", "POST /v1/policy", "GET /v1/me", "POST /v1/activate", "POST /v1/logout", "POST /v1/logout-others", "POST /v1/deactivate":
	default:
		if !projectRoute && !reviewRoute && !directoryRoute {
			fail(404, "Unknown account route.")
			return
		}
	}
	if len(r.Header.Values("Authorization")) != 1 {
		reply(nil, errSession)
		return
	}
	u, hash, err := s.authenticate(ctx, r.Header.Get("Authorization"))
	if err != nil {
		reply(nil, err)
		return
	}
	if r.URL.Path == "/v1/preferences" {
		s.preferences(w, r, u, fail)
		return
	}
	if directoryRoute {
		s.organisations(w, r, u, fail)
		return
	}
	if projectRoute || reviewRoute || route == "GET /v1/workspace" || route == "GET /v1/collection" || route == "GET /v1/legacy-marks" {
		membership, err := s.membership(ctx, u.AccountID)
		if err != nil {
			fail(503, "Workspace unavailable.")
			return
		}
		if route == "GET /v1/workspace" {
			reply(status{identity: u, Tier: "free", ProjectSync: s.projectSync, Workspace: membership}, nil)
			return
		}
		action := "projects.read"
		if projectRoute || reviewRoute {
			action = cloudAction(r.Method, r.URL.Path)
		}
		if !membership.Allows(action) {
			fail(403, "Workspace action unavailable.")
			return
		}
	}
	if r.URL.Path == "/v1/collection" {
		s.collection(w, r, u)
		return
	}
	if r.URL.Path == "/v1/legacy-marks" {
		s.legacy(w, r, u)
		return
	}
	if r.URL.Path == "/v1/policy" {
		s.policy(w, r, u, fail)
		return
	}
	if projectRoute || reviewRoute {
		if !s.projectSync {
			fail(403, "Project storage is disabled on this account service.")
			return
		}
		if reviewRoute {
			s.reviews(w, r, u, hash, fail)
			return
		}
		s.projects(w, r, u, fail)
		return
	}
	switch route {
	case "GET /v1/me":
		reply(s.plan(ctx, u, "", ""))
	case "POST /v1/activate":
		names := []string{"key"}
		if s.annual != nil {
			names = append(names, "offer")
		}
		v, ok := fields(w, r, names...)
		if !ok || v["key"] == "" || len(v["key"]) > 1024 {
			invalid()
			return
		}
		reply(s.resolve(ctx, u, "activate", v["offer"], v["key"]))
	default:
		if _, ok := fields(w, r); !ok {
			invalid()
			return
		}
		if route == "POST /v1/logout-others" {
			_, err = s.db.ExecContext(ctx, `DELETE FROM sessions WHERE account=? AND digest<>?
 AND EXISTS (SELECT 1 FROM sessions WHERE account=? AND digest=? AND until>?)`, u.AccountID, hash, u.AccountID, hash, s.now().Unix())
			if err == nil {
				s.forgetGoogle(u.AccountID, string(hash), true)
			}
			reply(map[string]bool{"ok": true}, err)
			return
		}
		if route == "POST /v1/deactivate" {
			reply(s.plan(ctx, u, "deactivate", ""))
			return
		}
		_, err = s.db.ExecContext(ctx, "DELETE FROM sessions WHERE digest=?", hash)
		if err == nil {
			s.forgetGoogle(u.AccountID, string(hash), false)
		}
		reply(map[string]bool{"ok": true}, err)
	}
}
