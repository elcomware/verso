package accountbridge

import (
	"context"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"time"

	"github.com/elcomware/social-studio/internal/plans"
)

// This callback is bound to a single workspace. Queue workers always fetch
// current decisions, never an editor preview or a cached paid grant.
func (b *bridge) decisions(s session, connected bool) plans.Source {
	return func(ctx context.Context) plans.Rules {
		var v result
		var code int
		if s.Token == "" {
			v, code = b.remote.call(ctx, "free", "", nil)
		} else {
			v, code = b.remote.status(ctx, s, "me", nil)
		}
		if code != 200 {
			return nil
		}
		tier := plans.Free
		if v.entitled(time.Now()) {
			tier = v.Tier.Public()
		}
		if v.Matrix == nil && v.Version == 0 {
			v.Matrix = plans.Default().Matrix
		}
		r := v.Matrix[tier]
		if r != nil && !connected {
			r["publish.automatic"] = 0
			r["publish.now"] = 0
		}
		return r
	}
}

// The account token stays in Go. Only relay the fixed administration route
// and the fields defined for the owner interface.
func (b *bridge) policy(w http.ResponseWriter, r *http.Request) {
	s := b.active.session
	if s.Token == "" || !s.valid() {
		fail(w, 403)
		return
	}
	if r.URL.RawQuery != "" || r.Method != "GET" && r.Method != "POST" {
		fail(w, 400)
		return
	}
	var body io.Reader
	if r.Method == "POST" {
		media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if media != "application/json" {
			fail(w, 400)
			return
		}
		body = http.MaxBytesReader(w, r.Body, 64<<10)
	}
	req, err := http.NewRequestWithContext(r.Context(), r.Method, b.remote.origin+"/v1/policy", body)
	if err != nil {
		fail(w, 503)
		return
	}
	req.Header.Set("Authorization", "Bearer "+s.Token)
	req.Header.Set("Content-Type", "application/json")
	res, err := b.remote.client.Do(req)
	if err != nil {
		fail(w, 503)
		return
	}
	defer res.Body.Close()
	switch res.StatusCode {
	case 200, 422:
		var data struct {
			Version int64         `json:"version,omitempty"`
			Current *plans.Policy `json:"current,omitempty"`
			Changes []string      `json:"changes,omitempty"`
			History []struct {
				Version   int64    `json:"version"`
				Actor     string   `json:"actor"`
				Published string   `json:"published"`
				Restored  int64    `json:"restored"`
				Changes   []string `json:"changes"`
			} `json:"history,omitempty"`
			Error string `json:"error,omitempty"`
		}
		if json.NewDecoder(io.LimitReader(res.Body, 2<<20)).Decode(&data) != nil {
			fail(w, 503)
			return
		}
		reply(w, res.StatusCode, data)
	case 409:
		reply(w, 409, map[string]string{"error": "The policy changed. Reload before publishing."})
	case 401, 403, 400:
		fail(w, res.StatusCode)
	default:
		fail(w, 503)
	}
}

// Cache only editor decisions for a short interruption in this session.
// No admin role, checkout, provider operation or token is cached here.
type editorLease struct {
	matrix  plans.Matrix
	version int64
	tier    plans.Tier
	until   time.Time
}

func (l *editorLease) remember(v result, now time.Time) {
	*l = editorLease{}
	if !v.entitled(now) || v.Version < 1 || v.Matrix[v.Tier.Public()] == nil {
		return
	}
	end := now.Add(15 * time.Minute)
	if end.After(v.SessionExpiry) {
		end = v.SessionExpiry
	}
	if v.Expires != nil && end.After(*v.Expires) {
		end = *v.Expires
	}
	*l = editorLease{v.Matrix, v.Version, v.Tier, end}
}
func (l editorLease) offline(s session, now time.Time) result {
	if !l.until.After(now) || !s.Expiry.After(now) {
		return result{}
	}
	return result{Matrix: l.matrix, Version: l.version, Tier: l.tier, Activated: true, Configured: true, Expires: &l.until, SessionExpiry: s.Expiry, AccountID: s.AccountID, Email: s.Email}
}
