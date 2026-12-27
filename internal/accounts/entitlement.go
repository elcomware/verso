package accounts

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/elcomware/social-studio/internal/plans"
)

// Keep the approved purchase mapping with the licence reference. Editing
// the catalogue cannot reassign a previously sold licence to another pack.
const annualSchema = `CREATE TABLE IF NOT EXISTS annual_grants(
 account TEXT NOT NULL REFERENCES accounts(id),slot TEXT NOT NULL,offer TEXT NOT NULL,
 product TEXT NOT NULL,reference TEXT NOT NULL,terms TEXT NOT NULL,
 PRIMARY KEY(account,slot),UNIQUE(product,reference));`

// Keep the existing flat offer fields readable for pre-release grants and
// webhook refreshes. An older grant never acquires new release rights.
type purchaseTerms struct {
	plans.Offer
	Release plans.PackRelease `json:"release,omitzero"`
}

type purchase struct {
	slot, key, ref string
	terms          purchaseTerms
}

func (s *service) verifier(p purchase) *freemius {
	token := s.annual.Products[id(p.terms.Product)]
	if token == "" {
		return nil
	}
	t := plans.Tier(p.key)
	if strings.HasPrefix(p.key, "pack.") {
		t = plans.Free
	}
	return &freemius{devices: s.deviceLimit, annual: &p.terms.Offer, now: s.now, product: id(p.terms.Product), plans: map[string]plans.Tier{id(p.terms.Plan): t}, token: token, env: "1", client: &http.Client{Transport: s.annual.transport, Timeout: 4 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
}
func (s *service) link(ctx context.Context, st status, key, secret string) (purchase, Grant, error) {
	item, ok := st.Annual[key]
	if !ok {
		return purchase{}, Grant{}, ErrIneligible
	}
	p := purchase{key: key, terms: purchaseTerms{Offer: item.Offer}, slot: "plan"}
	if item.Release != nil {
		p.terms.Release = *item.Release
	}
	if strings.HasPrefix(key, "pack.") {
		p.slot = key
	}
	f := s.verifier(p)
	if f == nil {
		return p, Grant{}, errDisabled
	}
	g, err := f.Verify(ctx, st.Email, secret)
	if err != nil {
		return p, Grant{}, err
	}
	p.ref = g.ID
	raw, _ := json.Marshal(p.terms)
	// Both the policy revision and the unique account slot are checked in
	// the write itself, after the request to the external provider.
	_, err = s.db.ExecContext(ctx, `INSERT OR IGNORE INTO annual_grants(account,slot,offer,product,reference,terms)
 SELECT ?,?,?,?,?,? WHERE (SELECT max(version) FROM plan_revisions)=?`, st.AccountID, p.slot, p.key, id(p.terms.Product), p.ref, string(raw), st.Version)
	if err != nil {
		return p, Grant{}, err
	}
	return p, g, nil
}
func (s *service) restoreAnnual(ctx context.Context, st status, action, key, secret string) (status, error) {
	st.Configured = true
	st.Packs = map[string]time.Time{}
	st.PackReleases = map[string]plans.PackRelease{}
	st.PackIssues = map[string]string{}
	var linked purchase
	var proof Grant
	var err error
	// An accepted event racing a read or activation invalidates only proof
	// collected before that event for this particular product and licence.
	var sequence int64
	if s.annual.eventGate != nil {
		if err := s.db.QueryRowContext(ctx, "SELECT coalesce(max(seq),0) FROM annual_events").Scan(&sequence); err != nil {
			return st, err
		}
	}
	if action == "activate" {
		linked, proof, err = s.link(ctx, st, key, secret)
		if err != nil {
			return st, err
		}
	} else if action == "deactivate" {
		if _, err = s.db.ExecContext(ctx, "DELETE FROM annual_grants WHERE account=? AND slot='plan'", st.AccountID); err != nil {
			return st, err
		}
	}
	rows, err := s.db.QueryContext(ctx, "SELECT slot,offer,reference,terms FROM annual_grants WHERE account=?", st.AccountID)
	if err != nil {
		return st, err
	}
	defer rows.Close()
	var purchases []purchase
	for rows.Next() {
		var p purchase
		var raw string
		if err = rows.Scan(&p.slot, &p.key, &p.ref, &raw); err != nil {
			return st, err
		}
		if json.Unmarshal([]byte(raw), &p.terms) != nil {
			return st, errProvider
		}
		purchases = append(purchases, p)
	}
	if err = rows.Err(); err != nil {
		return st, err
	}
	type checked struct {
		p   purchase
		g   Grant
		err error
	}
	results := make(chan checked, len(purchases))
	limit := make(chan struct{}, 4)
	for _, p := range purchases {
		go func() {
			if p == linked {
				results <- checked{p, proof, nil}
				return
			}
			limit <- struct{}{}
			defer func() { <-limit }()
			f := s.verifier(p)
			if f == nil {
				results <- checked{p, Grant{}, errProvider}
				return
			}
			g, err := f.Refresh(ctx, st.Email, p.ref)
			results <- checked{p, g, err}
		}()
	}
	confirmed := false
	for range purchases {
		c := <-results
		p, g := c.p, c.g
		var changed bool
		err := s.db.QueryRowContext(ctx, `SELECT EXISTS(
 SELECT 1 FROM annual_events e WHERE e.product=g.product AND e.reference=g.reference AND e.seq>?
 ) FROM annual_grants g WHERE account=? AND slot=? AND offer=? AND reference=? AND product=?`,
			sequence, st.AccountID, p.slot, p.key, p.ref, id(p.terms.Product)).Scan(&changed)
		if err == sql.ErrNoRows {
			continue
		}
		if err != nil {
			return st, err
		}
		if p.slot == "plan" {
			st.Activated = true
		}
		if changed && s.annual.eventGate != nil {
			c.err = errProvider
		}
		if c.err != nil || g.ID != p.ref || !s.now().Before(g.ExpiresAt) {
			issue := "inactive"
			switch {
			case errors.Is(c.err, errRefund):
				issue = "refund"
			case errors.Is(c.err, errTermEnded):
				issue = "expired"
			case c.err != nil && !errors.Is(c.err, ErrIneligible):
				issue = "retry"
				st.Error = "Some purchases could not be verified. Refresh to retry."
			}
			if strings.HasPrefix(p.key, "pack.") && p.slot == p.key {
				st.PackIssues[p.key] = issue
				// An existing licence occupies this slot even while paused.
				// Do not offer a duplicate purchase or a second activation.
				delete(st.Annual, p.key)
			}
			continue
		}
		if p == linked {
			confirmed = true
		}
		if p.slot == "plan" && g.Tier.Paid() {
			st.Tier = g.Tier
			st.ExpiresAt = &g.ExpiresAt
		} else if strings.HasPrefix(p.key, "pack.") && p.slot == p.key {
			st.Packs[p.key] = g.ExpiresAt
			if p.terms.Release.Valid() {
				st.PackReleases[p.key] = p.terms.Release
			}
		}
	}
	if action == "activate" && !confirmed {
		return st, errConflict
	}
	return st, nil
}
