package accounts

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/payments/gateways"
)

// Freemius uses a product-scoped API token stored only on the account host.
// Retain the immutable licence reference after proof, never a customer key.
type freemius struct {
	devices                       int
	annual                        *plans.Offer
	now                           func() time.Time
	product, token, env, checkout string
	plans                         map[string]plans.Tier
	checkoutTier                  plans.Tier
	client                        *http.Client
}

func positive(s string) bool {
	n, err := strconv.ParseInt(s, 10, 64)
	return err == nil && n > 0 && strconv.FormatInt(n, 10) == s
}

func NewFreemius(product, legacyPlans, token, checkoutPlan string, sandbox bool) (Provider, error) {
	return NewFreemiusPlans(product, plans.IDs{LegacyPro: legacyPlans}, token, checkoutPlan, sandbox)
}

func NewFreemiusPlans(product string, ids plans.IDs, token, checkoutPlan string, sandbox bool) (Provider, error) {
	if product == "" && ids == (plans.IDs{}) && token == "" && checkoutPlan == "" {
		return nil, nil
	}
	bad := errors.New("configure a numeric Freemius product, paid plans and account-host API token together")
	if !positive(product) || strings.TrimSpace(token) == "" || strings.ContainsAny(token, "\r\n") {
		return nil, bad
	}
	mapping, err := ids.Mapping()
	if err != nil {
		return nil, err
	}
	f := &freemius{product: product, plans: mapping, token: token, env: "0", client: &http.Client{
		Timeout: 4 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}
	if sandbox {
		f.env = "1"
	}
	if checkoutPlan != "" {
		if sandbox || !f.plans[checkoutPlan].Paid() {
			return nil, errors.New("checkout requires an allowed production plan")
		}
		f.checkoutTier = f.plans[checkoutPlan].Public()
		f.checkout = "https://checkout.freemius.com/product/" + product + "/plan/" + checkoutPlan + "/"
	}
	return f, nil
}

// WithSubscriptionGateways configures optional production routes before serving.
func WithSubscriptionGateways(h http.Handler, path string) error {
	if path == "" {
		return nil
	}
	s, ok := h.(*service)
	if !ok {
		return errors.New("subscription gateways require the Verso account service")
	}
	f, ok := s.provider.(*freemius)
	if !ok {
		return errors.New("subscription gateways require the Freemius provider")
	}
	routes, err := gateways.Load(path, f.product, f.plans, !f.Sandbox(), f.checkoutTier, f.checkout)
	if err != nil {
		return err
	}
	s.checkouts = routes
	return nil
}

func (f *freemius) Scope() string { return "freemius:" + f.product + ":" + f.env }
func (f *freemius) Sandbox() bool { return f.env == "1" }

func (f *freemius) get(ctx context.Context, route string, params url.Values, v any) error {
	endpoint := "https://api.freemius.com/v1/products/" + f.product + "/" + route + "?" + params.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", endpoint, nil)
	if err != nil {
		return errProvider
	}
	req.Header.Set("Authorization", "Bearer "+f.token)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Cache-Control", "no-store")
	response, err := f.client.Do(req)
	if err != nil {
		return errProvider
	}
	defer response.Body.Close()
	if response.StatusCode == 404 {
		return ErrIneligible
	}
	if response.StatusCode != http.StatusOK {
		return errProvider
	}
	const limit = 512 << 10
	data, err := io.ReadAll(io.LimitReader(response.Body, limit+1))
	if err != nil || len(data) > limit || json.Unmarshal(data, v) != nil {
		return errProvider
	}
	return nil
}

type license struct {
	Quota       *int            `json:"quota"`
	Pricing     json.Number     `json:"pricing_id"`
	ID          json.Number     `json:"id"`
	Product     json.Number     `json:"plugin_id"`
	Plan        json.Number     `json:"plan_id"`
	Owner       json.Number     `json:"user_id"`
	Environment json.Number     `json:"environment"`
	Cancelled   *bool           `json:"is_cancelled"`
	Expiration  json.RawMessage `json:"expiration"`
	Key         string          `json:"secret_key"`
}

const fieldsLicense = "quota,pricing_id,id,plugin_id,plan_id,user_id,environment,is_cancelled,expiration"

func (f *freemius) Verify(ctx context.Context, email, key string) (Grant, error) {
	var found struct {
		Licenses []license `json:"licenses"`
	}
	err := f.get(ctx, "licenses.json", url.Values{"search": {key}, "fields": {fieldsLicense + ",secret_key"}}, &found)
	if err != nil {
		return Grant{}, err
	}
	for _, l := range found.Licenses {
		// Search may also match partial keys and numeric IDs.
		if subtle.ConstantTimeCompare([]byte(l.Key), []byte(key)) == 1 {
			return f.owner(ctx, email, l)
		}
	}
	return Grant{}, ErrIneligible
}
func (f *freemius) Refresh(ctx context.Context, email, id string) (Grant, error) {
	if !positive(id) {
		return Grant{}, ErrIneligible
	}
	var l license
	if err := f.get(ctx, "licenses/"+id+".json", url.Values{"fields": {fieldsLicense}}, &l); err != nil {
		return Grant{}, err
	}
	if l.ID.String() != id {
		return Grant{}, ErrIneligible
	}
	return f.owner(ctx, email, l)
}

func (f *freemius) owner(ctx context.Context, email string, l license) (Grant, error) {
	_, mapped := f.plans[l.Plan.String()]
	if !mapped || !positive(l.ID.String()) || !positive(l.Owner.String()) || l.Product.String() != f.product || (f.annual == nil && !f.plans[l.Plan.String()].Paid()) || l.Environment.String() != f.env || l.Cancelled == nil || *l.Cancelled {
		return Grant{}, ErrIneligible
	}
	g := Grant{ID: l.ID.String(), Tier: f.plans[l.Plan.String()]}
	// An annual personal plan must match the operator's activation allowance.
	// Unlimited, missing and mismatched quotas require review. Pack grants
	// remain independent of the account's plan.
	if f.annual != nil && g.Tier.Paid() && (f.devices < 1 || l.Quota == nil || *l.Quota != f.devices) {
		return Grant{}, ErrIneligible
	}
	if string(l.Expiration) != "null" {
		var val string
		if json.Unmarshal(l.Expiration, &val) != nil {
			return Grant{}, ErrIneligible
		}
		end, err := providerTime(val)
		if err != nil || end.IsZero() {
			return Grant{}, ErrIneligible
		}
		g.ExpiresAt = end.UTC()
	}
	var owner struct {
		ID    json.Number `json:"id"`
		Email string      `json:"email"`
	}
	path := fmt.Sprintf("users/%s.json", l.Owner)
	if err := f.get(ctx, path, url.Values{"fields": {"id,email"}}, &owner); err != nil {
		return Grant{}, err
	}
	if owner.ID != l.Owner || canonical(owner.Email) != email {
		return Grant{}, ErrIneligible
	}
	if f.annual != nil {
		if err := f.paid(ctx, l, g.ExpiresAt); err != nil {
			return Grant{}, err
		}
	}
	return g, nil
}
func (f *freemius) Checkout() (string, plans.Tier) { return f.checkout, f.checkoutTier }
