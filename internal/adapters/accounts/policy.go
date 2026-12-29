package accounts

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"os"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
)

// Revisions are append-only. Recheck the current version before every
// operation, but never parse thousands of decisions for every audio chunk.
// Only the immutable policy is shared. No account grant or role is cached.
type policyRevision struct {
	version int64
	policy  plans.Policy
}

func (s *service) currentPolicy(ctx context.Context) (plans.Policy, int64, error) {
	var head int64
	if err := s.db.QueryRowContext(ctx, "SELECT MAX(version) FROM plan_revisions").Scan(&head); err != nil {
		return plans.Policy{}, 0, err
	}
	if p := s.current.Load(); p != nil && p.version == head {
		return p.policy, head, nil
	}
	policy, v, err := s.snapshot(ctx, head)
	if err == nil {
		s.current.Store(&policyRevision{v, policy})
	}
	return policy, v, err
}

// When all columns agree, no licence can affect the decision. Otherwise
// verify the subscription for this specific operation, even during transfers.
func (s *service) permits(ctx context.Context, user identity, key string) (bool, error) {
	policy, _, err := s.currentPolicy(ctx)
	if err != nil {
		return false, err
	}
	base := policy.Matrix[plans.Free].Enabled(key)
	for _, r := range policy.Matrix {
		if r.Enabled(key) != base {
			st, err := s.plan(ctx, user, "", "")
			if err != nil {
				return false, err
			}
			return st.Matrix[st.Tier.Public()].Enabled(key), nil
		}
	}
	return base, nil
}

type revision struct {
	Version   int64    `json:"version"`
	Actor     string   `json:"actor"`
	Published string   `json:"published"`
	Restored  int64    `json:"restored"`
	Changes   []string `json:"changes"`
}
type edit struct {
	Base            int64         `json:"base"`
	Restore         int64         `json:"restore"`
	Draft           *plans.Policy `json:"draft,omitempty"`
	ApplyToExisting bool          `json:"applyToExisting"`
	Preview         bool          `json:"preview"`
}

func (s *service) snapshot(ctx context.Context, version int64) (plans.Policy, int64, error) {
	var p plans.Policy
	var raw, actor string
	err := s.db.QueryRowContext(ctx, "SELECT version,actor,snapshot FROM plan_revisions WHERE version=? OR ?=0 ORDER BY version DESC LIMIT 1", version, version).Scan(&version, &actor, &raw)
	if err == nil {
		err = json.Unmarshal([]byte(raw), &p)
	}
	if err == nil {
		// The old installation seed was never an owner decision. Adopt
		// the new pack and publication defaults only for that system seed.
		// No account revision, offer or customer purchase is rewritten.
		if _, current := p.Matrix[plans.Free]["sync.google"]; !current && version == 1 && actor == "system" && len(p.Offers) == 0 {
			p = plans.Default()
		}
		for tier, rules := range p.Matrix {
			rules.Upgrade(tier)
		}
		err = p.Validate()
	}
	return p, version, err
}

// Reject duplicate fields and null toggles before Go can collapse them to
// another value. The policy schema only contains nested objects and scalars.
func strictObject(d *json.Decoder) bool {
	seen := map[string]bool{}
	for d.More() {
		k, e := d.Token()
		key, ok := k.(string)
		if e != nil || !ok || seen[key] {
			return false
		}
		seen[key] = true
		v, e := d.Token()
		if e != nil || v == nil {
			return false
		}
		if v == json.Delim('{') && !strictObject(d) {
			return false
		}
		if v == json.Delim('[') {
			return false
		}
	}
	v, e := d.Token()
	return e == nil && v == json.Delim('}')
}

// WithOfferDrafts runs before serving. Keep unpriced IDs outside policy
// revisions, listings and licence verification, even on the sandbox host.
func WithOfferDrafts(h http.Handler, path string, sandbox bool) error {
	if path == "" {
		return nil
	}
	s, ok := h.(*service)
	invalid := errors.New("invalid sandbox offer drafts")
	if !ok || !sandbox || s.owner == "" {
		return invalid
	}
	f, err := os.Open(path)
	if err != nil {
		return invalid
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() {
		return invalid
	}
	raw, err := io.ReadAll(io.LimitReader(f, 8193))
	if err != nil || len(raw) > 8192 {
		return invalid
	}
	d := json.NewDecoder(bytes.NewReader(raw))
	if v, e := d.Token(); e != nil || v != json.Delim('{') || !strictObject(d) {
		return invalid
	}
	var drafts map[string]map[string]int64
	if json.Unmarshal(raw, &drafts) != nil || len(drafts) == 0 {
		return invalid
	}
	ids := map[string]plans.DraftIDs{}
	seen := map[plans.DraftIDs]bool{}
	for key, fields := range drafts {
		pair := plans.DraftIDs{Product: fields["product"], Plan: fields["plan"]}
		if len(fields) != 2 || !pair.Valid(key) || seen[pair] {
			return invalid
		}
		seen[pair] = true
		ids[key] = pair
	}
	s.drafts = ids
	return nil
}

func (s *service) policy(w http.ResponseWriter, r *http.Request, u identity, fail func(int, string)) {
	if u.AccountID == "" || u.AccountID != s.owner {
		fail(403, "owner")
		return
	}
	ctx := r.Context()
	unavailable := func() { fail(503, "plan_settings") }
	current, version, err := s.snapshot(ctx, 0)
	if err != nil {
		unavailable()
		return
	}
	if r.Method == "GET" {
		rows, err := s.db.QueryContext(ctx, "SELECT version,actor,published,restored,changes FROM plan_revisions WHERE version<=? ORDER BY version DESC LIMIT 50", version)
		if err != nil {
			unavailable()
			return
		}
		defer rows.Close()
		history := []revision{}
		for rows.Next() {
			var v revision
			var raw string
			if rows.Scan(&v.Version, &v.Actor, &v.Published, &v.Restored, &raw) != nil || json.Unmarshal([]byte(raw), &v.Changes) != nil {
				unavailable()
				return
			}
			history = append(history, v)
		}
		if rows.Err() != nil {
			unavailable()
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"version": version, "current": current, "history": history, "draftIDs": s.drafts})
		return
	}
	kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, plans.MaxPolicyBytes))
	d := json.NewDecoder(bytes.NewReader(raw))
	first, _ := d.Token()
	typed := json.NewDecoder(bytes.NewReader(raw))
	typed.DisallowUnknownFields()
	var e edit
	if err != nil || kind != "application/json" || first != json.Delim('{') || !strictObject(d) || typed.Decode(&e) != nil || typed.Decode(new(any)) != io.EOF || (e.Draft == nil) == (e.Restore == 0) {
		fail(400, "plan_draft")
		return
	}
	conflict := func() { fail(409, "plan_changed") }
	if e.Base != version {
		conflict()
		return
	}
	if e.Restore != 0 {
		if e.Restore < 1 || e.Restore >= version {
			fail(400, "plan_version")
			return
		}
		restored, _, err := s.snapshot(ctx, e.Restore)
		if err != nil {
			unavailable()
			return
		}
		e.Draft = &restored
	}
	if err := e.Draft.Validate(); err != nil {
		fail(422, "plan_invalid")
		return
	}
	changes := current.Changes(*e.Draft)
	if len(changes) == 0 {
		fail(422, "plan_unchanged")
		return
	}
	if !e.Preview {
		if !e.ApplyToExisting {
			fail(422, "plan_confirm")
			return
		}
		content, _ := json.Marshal(e.Draft)
		summary, _ := json.Marshal(changes)
		// One conditional insert is the compare-and-swap, audit and publication.
		res, err := s.db.ExecContext(ctx, `INSERT INTO plan_revisions(version,actor,published,restored,changes,snapshot)
   SELECT ?,?,?,?,?,? WHERE (SELECT MAX(version) FROM plan_revisions)=?`, version+1, u.AccountID, s.now().UTC().Format(time.RFC3339), e.Restore, string(summary), string(content), version)
		if err != nil {
			unavailable()
			return
		}
		if n, err := res.RowsAffected(); err != nil || n != 1 {
			conflict()
			return
		}
		version++
	}
	_ = json.NewEncoder(w).Encode(map[string]any{"changes": changes, "version": version, "current": e.Draft})
}
