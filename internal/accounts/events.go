package accounts

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"
)

const sandboxEventPrefix = "/v1/freemius/sandbox/"

// Never retain the payload. It can include customer details and keys.
// Receipt order tracks local reconciliation, not the order of purchases.
const eventSchema = `CREATE TABLE IF NOT EXISTS annual_events(
 seq INTEGER PRIMARY KEY, product TEXT NOT NULL, event_id TEXT NOT NULL,
 reference TEXT NOT NULL, kind TEXT NOT NULL, checked_at INTEGER NOT NULL,
 outcome TEXT NOT NULL, paid_until INTEGER, UNIQUE(product,event_id));
 CREATE INDEX IF NOT EXISTS annual_event_scope ON annual_events(product,reference,seq);`

func (r *registry) enableEvents() error {
	seen := make(map[string]bool)
	for _, token := range r.Products {
		seen[token] = true
	}
	for product, secret := range r.WebhookSecrets {
		if r.Products[product] == "" || seen[secret] || len(secret) < 16 || strings.ContainsAny(secret, " \t\r\n") {
			return invalidAnnual
		}
		seen[secret] = true
	}
	// One private account host. Limit event-triggered reads independently
	// of sign-in and never hold a SQLite transaction over a network request.
	r.eventGate = make(chan struct{}, 1)
	return nil
}

type eventObject struct {
	ID          json.Number `json:"id"`
	Product     json.Number `json:"plugin_id"`
	License     json.Number `json:"license_id"`
	Environment json.Number `json:"environment"`
}

type notification struct {
	ID          json.Number     `json:"id"`
	Product     json.Number     `json:"plugin_id"`
	Kind        string          `json:"type"`
	Environment json.RawMessage `json:"environment"`
	Objects     struct {
		License      *eventObject `json:"license"`
		Payment      *eventObject `json:"payment"`
		Subscription *eventObject `json:"subscription"`
	} `json:"objects"`
}

// A notification is only a hint to re-read an existing licence. Ignore
// all embedded claims about the buyer, payment amount, expiry or tier.
func (n notification) reference(product string) string {
	if !positive(n.ID.String()) || n.Product.String() != product {
		return ""
	}
	if n.Environment != nil && string(n.Environment) != "1" && string(n.Environment) != `"1"` {
		return ""
	}
	switch n.Kind {
	case "license.activated", "license.cancelled", "license.created", "license.deactivated",
		"license.deleted", "license.expired", "license.extended", "license.ownership.changed",
		"license.quota.changed", "license.shortened", "license.updated", "license.plan.changed",
		"subscription.created", "subscription.cancelled", "subscription.renewal.failed",
		"subscription.renewal.failed.last", "subscription.renewal.retry",
		"payment.created", "payment.refund", "payment.dispute.created", "payment.dispute.closed",
		"payment.dispute.lost", "payment.dispute.won":
	default:
		return ""
	}
	var ref string
	for _, obj := range []*eventObject{n.Objects.License, n.Objects.Payment, n.Objects.Subscription} {
		if obj == nil {
			continue
		}
		if obj.Product != n.Product || obj.Environment != "1" {
			return ""
		}
		current := obj.License.String()
		if obj == n.Objects.License {
			current = obj.ID.String()
		}
		if !positive(current) || ref != "" && current != ref {
			return ""
		}
		ref = current
	}
	return ref
}

func (s *service) sandboxEvent(w http.ResponseWriter, r *http.Request, product string) int {
	if s.annual == nil || s.annual.eventGate == nil || s.annual.WebhookSecrets[product] == "" {
		return http.StatusNotFound
	}
	kind, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || kind != "application/json" || r.Header.Get("Content-Encoding") != "" {
		return http.StatusUnsupportedMediaType
	}
	sig := r.Header.Values("X-Signature")
	if len(sig) != 1 || len(sig[0]) != sha256.Size*2 {
		return http.StatusUnauthorized
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 256<<10))
	if err != nil {
		return http.StatusBadRequest
	}
	mac := hmac.New(sha256.New, []byte(s.annual.WebhookSecrets[product]))
	mac.Write(raw)
	supplied, err := hex.DecodeString(sig[0])
	if err != nil || !hmac.Equal(supplied, mac.Sum(nil)) {
		return http.StatusUnauthorized
	}
	var n notification
	if !utf8.Valid(raw) || json.Unmarshal(raw, &n) != nil {
		return http.StatusBadRequest
	}
	ref := n.reference(product)
	if ref == "" {
		return http.StatusUnprocessableEntity
	}
	ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
	defer cancel()
	select {
	case s.annual.eventGate <- struct{}{}:
		defer func() { <-s.annual.eventGate }()
	case <-ctx.Done():
		return http.StatusServiceUnavailable
	}
	if err := s.reconcileEvent(ctx, product, ref, n.ID.String(), n.Kind); err != nil {
		if errors.Is(err, errConflict) {
			return http.StatusConflict
		}
		return http.StatusServiceUnavailable
	}
	return http.StatusNoContent
}

func (s *service) reconcileEvent(ctx context.Context, product, ref, event, kind string) error {
	var priorRef, priorKind string
	err := s.db.QueryRowContext(ctx, "SELECT reference,kind FROM annual_events WHERE product=? AND event_id=?", product, event).Scan(&priorRef, &priorKind)
	if err == nil {
		if priorRef != ref || priorKind != kind {
			return errConflict
		}
		return nil
	}
	if err != sql.ErrNoRows {
		return err
	}

	var p purchase
	var email, raw string
	err = s.db.QueryRowContext(ctx, `SELECT a.email,g.offer,g.terms FROM annual_grants g
 JOIN accounts a ON a.id=g.account WHERE g.product=? AND g.reference=?`, product, ref).Scan(&email, &p.key, &raw)
	outcome := "unlinked"
	var until sql.NullInt64
	if err == nil {
		if json.Unmarshal([]byte(raw), &p.terms) != nil || id(p.terms.Product) != product {
			return errProvider
		}
		f := s.verifier(p)
		if f == nil {
			return errProvider
		}
		g, e := f.Refresh(ctx, email, ref)
		switch {
		case errors.Is(e, ErrIneligible):
			outcome = "inactive"
		case e != nil:
			// Do not acknowledge a transient failure. The same ID can retry.
			return e
		case g.ID == ref && s.now().Before(g.ExpiresAt):
			outcome = "paid"
			until = sql.NullInt64{Int64: g.ExpiresAt.Unix(), Valid: true}
		default:
			outcome = "inactive"
		}
	} else if err != sql.ErrNoRows {
		return err
	}
	_, err = s.db.ExecContext(ctx, `INSERT INTO annual_events(product,event_id,reference,kind,checked_at,outcome,paid_until)
 VALUES(?,?,?,?,?,?,?) ON CONFLICT(product,event_id) DO NOTHING`, product, event, ref, kind, s.now().Unix(), outcome, until)
	return err
}
