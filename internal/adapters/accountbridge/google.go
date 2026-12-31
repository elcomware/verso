package accountbridge

import (
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	features "github.com/elcomware/verso/internal/infrastructure/release"
)

const googlePrefix = "/api/account/google/"

var requestProof = regexp.MustCompile("^[0-9a-f]{64}$")

type googlePending struct {
	mode, proof string
	expires     time.Time
}

// The private proof never enters the browser, URLs, the project or disk.
// Switching account or organisation replaces the pending flow as well.
func (b *bridge) googleAccount(w http.ResponseWriter, r *http.Request) {
	a := b.active
	if r.URL.RawQuery != "" || r.URL.RawPath != "" || r.URL.ForceQuery {
		fail(w, 400)
		return
	}
	if a.Token != "" && (!a.session.valid() || a.rejected) {
		fail(w, 401)
		return
	}
	route := strings.TrimPrefix(r.URL.Path, googlePrefix)
	if route == "status" && r.Method == "GET" {
		v, status := b.remote.call(r.Context(), "google/status", a.Token, nil)
		if status != 200 {
			fail(w, status)
			return
		}
		linked := v.GoogleEnabled && a.Token != "" && v.GoogleLinked
		reply(w, 200, map[string]bool{"googleOnly": v.GoogleOnly, "enabled": v.GoogleEnabled, "linked": linked, "drive": linked && v.Drive && b.config.Features.Enabled(features.Drive)})
		return
	}
	if r.Method != "POST" {
		http.NotFound(w, r)
		return
	}
	kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024))
	var fields map[string]string
	if kind != "application/json" || dec.Decode(&fields) != nil || fields == nil || dec.Decode(new(any)) != io.EOF {
		fail(w, 400)
		return
	}
	ctx := r.Context()
	switch route {
	case "start":
		mode := fields["mode"]
		if mode == "drive" && !b.config.Features.Enabled(features.Drive) {
			fail(w, 403)
			return
		}
		if len(fields) != 1 || (mode != "login" && mode != "link" && mode != "drive") || (a.Token == "") != (mode == "login") {
			fail(w, 400)
			return
		}
		a.google = googlePending{}
		v, status := b.remote.call(ctx, "google/start", a.Token, map[string]string{"mode": mode, "device": b.config.Device})
		if status != 200 {
			fail(w, status)
			return
		}
		u, err := url.Parse(v.GoogleURL)
		if err != nil || u.Scheme != "https" || u.Host != "accounts.google.com" || u.User != nil || u.EscapedPath() != "/o/oauth2/v2/auth" || u.Fragment != "" || u.Query().Get("state") == "" || !requestProof.MatchString(v.GoogleRequestID) || strings.Contains(v.GoogleURL, v.GoogleRequestID) {
			fail(w, 503)
			return
		}
		a.google = googlePending{mode, v.GoogleRequestID, time.Now().Add(15 * time.Minute)}
		reply(w, 200, map[string]string{"url": v.GoogleURL})
	case "cancel":
		if len(fields) != 0 {
			fail(w, 400)
			return
		}
		// Discard the installation's private proof before acknowledging a
		// cancellation. A late code can no longer complete this handoff.
		a.google = googlePending{}
		reply(w, 200, map[string]bool{"ok": true})
	case "finish":
		pending := a.google
		if pending.proof != "" && !pending.expires.After(time.Now()) {
			a.google = googlePending{}
			fail(w, http.StatusGone)
			return
		}
		if len(fields) != 1 || !validCode.MatchString(fields["code"]) || pending.proof == "" {
			fail(w, 400)
			return
		}
		v, status := b.remote.call(ctx, "google/finish", a.Token, map[string]string{"code": fields["code"], "requestId": pending.proof})
		if status != 200 {
			fail(w, status)
			return
		}
		a.google = googlePending{}
		if !v.valid(time.Now()) {
			fail(w, 503)
			return
		}
		if pending.mode != "login" {
			if v.AccountID != a.AccountID || v.Email != a.Email {
				fail(w, 403)
				return
			}
			reply(w, 200, map[string]bool{"ok": true})
			return
		}
		next := session{v.AccountID, v.Email, v.SessionExpiry, v.Token}
		if !next.valid() {
			fail(w, 503)
			return
		}
		if err := b.switchTo(next); err != nil {
			b.remote.call(ctx, "logout", v.Token, map[string]string{})
			fail(w, 500)
			return
		}
		b.report(w, v, "")
	case "disconnect":
		if !a.session.valid() || len(fields) != 0 {
			fail(w, 400)
			return
		}
		a.google = googlePending{}
		a.transfer.stop()
		v, status := b.remote.call(ctx, "google/drive-disconnect", a.Token, fields)
		if status != 200 {
			fail(w, status)
			return
		}
		if !v.OK {
			fail(w, 503)
			return
		}
		reply(w, 200, map[string]bool{"ok": true})
	default:
		http.NotFound(w, r)
	}
}
