package accounts

import (
	"context"
	"encoding/json"
	"fmt"
	"math/big"
	"net/url"
	"strings"
	"time"
)

var (
	errTermEnded = fmt.Errorf("annual term ended: %w", ErrIneligible)
	errRefund    = fmt.Errorf("refund reported: %w", ErrIneligible)
)

// A subscription can be cancelled and still have paid time remaining.
// A revoked licence or a reversed payment is a different decision.
type binding struct {
	Product     json.Number `json:"plugin_id"`
	Plan        json.Number `json:"plan_id"`
	Pricing     json.Number `json:"pricing_id"`
	License     json.Number `json:"license_id"`
	User        json.Number `json:"user_id"`
	Environment json.Number `json:"environment"`
	Currency    string      `json:"currency"`
}
type payment struct {
	binding
	ID           json.Number `json:"id"`
	Subscription json.Number `json:"subscription_id"`
	Bound        json.Number `json:"bound_payment_id"`
	Kind         string      `json:"type"`
	Gross        json.Number `json:"gross"`
	Created      string      `json:"created"`
}
type subscription struct {
	binding
	ID    json.Number `json:"id"`
	Cycle json.Number `json:"billing_cycle"`
}

func (f *freemius) matches(b binding, l license) bool {
	return b.Product == l.Product && b.User == l.Owner && b.Plan == l.Plan && b.Pricing == l.Pricing && b.License == l.ID && b.Environment == "1" && strings.EqualFold(b.Currency, f.annual.Currency)
}
func amountMatches(n json.Number, minor int64) bool {
	// Published sandbox offers are full-price, two-decimal amounts before tax.
	if len(n) > 30 || strings.ContainsAny(n.String(), "eE/") {
		return false
	}
	amount, ok := new(big.Rat).SetString(n.String())
	return ok && amount.Cmp(big.NewRat(minor, 100)) == 0
}
func providerTime(val string) (time.Time, error) {
	t, err := time.Parse(time.DateTime, val)
	if err != nil {
		return time.Parse(time.RFC3339, val)
	}
	return t, nil
}

// Re-read canonical state on every refresh. Browser redirects, local clocks
// on clients and the order of notification delivery cannot mint grants.
func (f *freemius) paid(ctx context.Context, l license, end time.Time) error {
	now := f.now()
	if !end.IsZero() && !end.After(now) {
		return errTermEnded
	}
	if end.IsZero() || l.Pricing.String() != id(f.annual.Price) {
		return ErrIneligible
	}
	var list struct {
		Payments []payment `json:"payments"`
	}
	q := url.Values{"search_user_id": {l.Owner.String()}, "filter": {"all"}, "count": {"50"}, "from": {end.AddDate(-1, 0, -1).UTC().Format(time.DateTime)}, "fields": {"id,plugin_id,plan_id,pricing_id,license_id,user_id,environment,currency,subscription_id,bound_payment_id,type,gross,created"}}
	if err := f.get(ctx, "payments.json", q, &list); err != nil {
		return err
	}
	// Never infer settlement from an incomplete page of payment history.
	if len(list.Payments) >= 50 {
		return errProvider
	}
	var latest payment
	var when time.Time
	for _, p := range list.Payments {
		if p.Kind != "payment" || !f.matches(p.binding, l) {
			continue
		}
		at, err := providerTime(p.Created)
		if err != nil || at.After(now) || !at.Before(end) || at.AddDate(1, 0, 1).Before(end) {
			continue
		}
		if at.After(when) {
			latest = p
			when = at
		}
	}
	if !positive(latest.ID.String()) || !positive(latest.Subscription.String()) || !amountMatches(latest.Gross, f.annual.AnnualMinor) {
		return ErrIneligible
	}
	for _, p := range list.Payments {
		if p.Kind == "refund" && p.Bound == latest.ID {
			return errRefund
		}
		if p.Kind != "payment" && (p.Bound == latest.ID || p.License == l.ID && !positive(p.Bound.String())) {
			return ErrIneligible
		}
	}
	var sub subscription
	if err := f.get(ctx, "subscriptions/"+latest.Subscription.String()+".json", url.Values{"fields": {"id,plugin_id,plan_id,pricing_id,license_id,user_id,environment,currency,billing_cycle"}}, &sub); err != nil {
		return err
	}
	if !f.matches(sub.binding, l) || sub.ID != latest.Subscription || sub.Cycle != "12" {
		return ErrIneligible
	}
	return nil
}
