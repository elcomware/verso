package accountbridge

import (
	"context"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
)

// This callback is bound to a single workspace. Queue workers always fetch
// current decisions, never an editor preview or a cached paid grant.
func (b *bridge) decisions(s session, connected bool) plans.Source {
	return b.remote.decisionsFor(s, connected, s.AccountID, b.config.Build)
}
func (client remote) decisionsFor(s session, connected bool, workspaceID string, build plans.Build) plans.Source {
	return func(ctx context.Context) plans.Rules {
		var v result
		var code int
		if s.Token == "" {
			v, code = client.call(ctx, "free", "", nil)
		} else {
			v, code = client.status(ctx, s, "me", nil)
		}
		if code != 200 || s.Token != "" && (v.Workspace.ID != workspaceID || !v.Workspace.Allows("projects.read")) {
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
		for name := range v.activePacks(time.Now()) {
			if r != nil {
				r[name] = 1
				if release := v.PackReleases[name]; release.Valid() {
					r[release.GrantKey(name)] = 1
				}
			}
		}
		if r != nil && (!connected || !v.Workspace.Allows("jobs.publish") && s.Token != "") {
			r["publish.automatic"] = 0
			r["publish.now"] = 0
		}
		if r == nil {
			return nil
		}
		return build.Apply(tier, r)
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
		body = http.MaxBytesReader(w, r.Body, plans.MaxPolicyBytes)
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
			Version  int64                     `json:"version,omitempty"`
			DraftIDs map[string]plans.DraftIDs `json:"draftIDs,omitempty"`
			Current  *plans.Policy             `json:"current,omitempty"`
			Changes  []string                  `json:"changes,omitempty"`
			History  []struct {
				Version   int64    `json:"version"`
				Actor     string   `json:"actor"`
				Published string   `json:"published"`
				Restored  int64    `json:"restored"`
				Changes   []string `json:"changes"`
			} `json:"history,omitempty"`
			Error string `json:"error,omitempty"`
		}
		if json.NewDecoder(io.LimitReader(res.Body, 64<<20)).Decode(&data) != nil {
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
	packs   map[string]time.Time
	annual  bool
}

// Forward only known public pack names and fixed reason codes. No provider
// response, licence ID or customer detail belongs in the notice.
func (v result) packIssues(now time.Time) map[string]string {
	issues := make(map[string]string)
	if !v.valid(now) || !v.Configured || !v.AnnualMode {
		return issues
	}
	for key, reason := range v.PackIssues {
		if _, known := v.Matrix[plans.Free][key]; !known || !strings.HasPrefix(key, "pack.") || v.Packs[key].After(now) {
			continue
		}
		switch reason {
		case "refund", "inactive", "expired", "retry":
			issues[key] = reason
		}
	}
	return issues
}

func (v result) activePacks(now time.Time) map[string]time.Time {
	result := make(map[string]time.Time)
	if !v.valid(now) || !v.Configured || !v.AnnualMode {
		return result
	}
	for key, end := range v.Packs {
		_, known := v.Matrix[plans.Free][key]
		if known && strings.HasPrefix(key, "pack.") && end.After(now) {
			result[key] = end
		}
	}
	return result
}
func (l *editorLease) remember(v result, now time.Time) {
	*l = editorLease{}
	if v.Version < 1 || v.Matrix[v.Tier.Public()] == nil {
		return
	}
	end := now.Add(15 * time.Minute)
	if end.After(v.SessionExpiry) {
		end = v.SessionExpiry
	}
	packs := v.activePacks(now)
	for key, e := range packs {
		if e.After(end) {
			packs[key] = end
		}
	}
	if !v.entitled(now) && len(packs) == 0 {
		return
	}
	if !v.entitled(now) {
		v.Tier = plans.Free
	}
	if v.Expires != nil && end.After(*v.Expires) {
		end = *v.Expires
	}
	*l = editorLease{v.Matrix, v.Version, v.Tier, end, packs, v.AnnualMode}
}
func (l editorLease) offline(s session, now time.Time) result {
	if !s.Expiry.After(now) {
		return result{}
	}
	v := result{Matrix: l.matrix, Version: l.version, Tier: plans.Free, Configured: true, SessionExpiry: s.Expiry, AccountID: s.AccountID, Email: s.Email, AnnualMode: l.annual, Packs: l.packs}
	v.Packs = v.activePacks(now)
	if l.until.After(now) && l.tier.Paid() {
		v.Tier = l.tier
		v.Activated = true
		v.Expires = &l.until
	}
	if !v.Activated && len(v.Packs) == 0 {
		return result{}
	}
	return v
}
