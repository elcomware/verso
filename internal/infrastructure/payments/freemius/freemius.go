package freemius

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
)

// No product secret, developer token or user identity is needed by these
// endpoints. Never propagate upstream errors. They can contain the key.
var (
	errUnavailable = errors.New("Could not verify the license. Check your connection and try again.")
	errRejected    = errors.New("Freemius could not confirm this license for this installation.")
	errIneligible  = errors.New("This license does not grant a paid plan in this environment.")
	errStorage     = errors.New("Could not update local license storage.")
	errDifferent   = errors.New("Re-enter the original key and deactivate it before switching licenses.")
)

type freemius struct {
	checkouts    map[plans.Tier]string
	checkout     string
	client       *http.Client
	product      int64
	plans        map[string]plans.Tier
	checkoutTier plans.Tier
	sandbox      bool
}

// The only values retained from activation are the install binding and
// customer-supplied key. The provider can return unrelated secrets as well.
type credentials struct {
	UID     string `json:"uid"`
	Key     string `json:"license_key"`
	Install int64  `json:"install_id,omitempty"`
	Title   string `json:"title,omitempty"`
}

func (f freemius) request(ctx context.Context, path string, body *credentials, result any) error {
	method := http.MethodGet
	var data io.Reader
	if body != nil {
		method = http.MethodPost
		raw, err := json.Marshal(body)
		if err != nil {
			return errUnavailable
		}
		data = bytes.NewReader(raw)
	}
	endpoint := fmt.Sprintf("https://api.freemius.com/v1/products/%d/%s", f.product, path)
	req, err := http.NewRequestWithContext(ctx, method, endpoint, data)
	if err != nil {
		return errUnavailable
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Cache-Control", "no-store")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := f.client.Do(req)
	if err != nil {
		return errUnavailable
	}
	defer res.Body.Close()
	switch res.StatusCode {
	case 400, 401, 402, 403, 404:
		return errRejected
	case 200:
	default:
		return errUnavailable
	}
	const maxReply = 64 << 10
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxReply+1))
	if err != nil || len(raw) > maxReply || json.Unmarshal(raw, result) != nil {
		return errUnavailable
	}
	return nil
}

func id(n json.Number) int64 {
	v, err := n.Int64()
	if err != nil || v < 1 {
		return 0
	}
	return v
}

func (f freemius) activate(ctx context.Context, c credentials) (int64, error) {
	c.Title = "Elcomware Verso · " + c.UID[:6]
	var result struct {
		Product json.Number `json:"plugin_id"`
		Install json.Number `json:"install_id"`
		Plan    json.Number `json:"license_plan_id"`
	}
	if err := f.request(ctx, "licenses/activate.json", &c, &result); err != nil {
		return 0, err
	}
	if id(result.Product) != f.product || id(result.Install) == 0 {
		return 0, errUnavailable
	}
	if !f.plans[result.Plan.String()].Paid() {
		return id(result.Install), errIneligible
	}
	return id(result.Install), nil
}

func (f freemius) validate(ctx context.Context, c credentials, now time.Time) (plans.Tier, time.Time, error) {
	query := url.Values{
		"uid": {c.UID}, "license_key": {c.Key},
		"fields": {"plugin_id,plan_id,expiration,is_cancelled,environment"},
	}
	path := fmt.Sprintf("installs/%d/license.json?%s", c.Install, query.Encode())
	var result struct {
		Product     json.Number     `json:"plugin_id"`
		Plan        json.Number     `json:"plan_id"`
		Cancelled   *bool           `json:"is_cancelled"`
		Expires     json.RawMessage `json:"expiration"`
		Environment json.Number     `json:"environment"`
	}
	if err := f.request(ctx, path, nil, &result); err != nil {
		return plans.Free, time.Time{}, err
	}
	if id(result.Product) != f.product || !f.plans[result.Plan.String()].Paid() ||
		result.Cancelled == nil || *result.Cancelled ||
		(f.sandbox && result.Environment != "1") || (!f.sandbox && result.Environment != "0") {
		return plans.Free, time.Time{}, errIneligible
	}
	if string(result.Expires) == "null" {
		return f.plans[result.Plan.String()], time.Time{}, nil
	}
	var value string
	if json.Unmarshal(result.Expires, &value) != nil {
		return plans.Free, time.Time{}, errIneligible
	}
	end, err := time.Parse(time.DateTime, value)
	if err != nil {
		end, err = time.Parse(time.RFC3339, value)
	}
	if err != nil || !end.After(now) {
		return plans.Free, time.Time{}, errIneligible
	}
	return f.plans[result.Plan.String()], end, nil
}

func (f freemius) deactivate(ctx context.Context, c credentials) error {
	var result struct {
		Product json.Number `json:"plugin_id"`
		Install json.Number `json:"id"`
	}
	if err := f.request(ctx, "licenses/deactivate.json?fields=id,plugin_id", &c, &result); err != nil {
		return err
	}
	if id(result.Product) != f.product || id(result.Install) != c.Install {
		return errUnavailable
	}
	return nil
}
