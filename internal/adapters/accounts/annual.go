package accounts

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
)

type approval struct {
	plans.Listing
	Sandbox string `json:"sandbox"`
	Context string `json:"context"`
}
type registry struct {
	transport      http.RoundTripper
	eventGate      chan struct{}
	WebhookSecrets map[string]string   `json:"webhookSecrets,omitempty"`
	Products       map[string]string   `json:"products"`
	Offers         map[string]approval `json:"offers"`
}

var invalidAnnual = errors.New("invalid private annual sandbox configuration")

// WithAnnualSandbox must be called before serving the account host.
// All dashboard values come from an operator-only file outside the app.
func WithAnnualSandbox(h http.Handler, path string, sandbox bool) error {
	if path == "" {
		return nil
	}
	s, ok := h.(*service)
	if !ok || !sandbox || s.provider != nil {
		return invalidAnnual
	}
	f, err := os.Open(path)
	if err != nil {
		return invalidAnnual
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Mode().Perm()&0077 != 0 || info.Size() > 128<<10 {
		return invalidAnnual
	}
	raw, err := io.ReadAll(io.LimitReader(f, 128<<10+1))
	if err != nil || len(raw) > 128<<10 {
		return invalidAnnual
	}
	d := json.NewDecoder(bytes.NewReader(raw))
	if first, e := d.Token(); e != nil || first != json.Delim('{') || !strictObject(d) {
		return invalidAnnual
	}
	d = json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	var r registry
	if d.Decode(&r) != nil || d.Decode(new(any)) != io.EOF || len(r.Offers) == 0 {
		return invalidAnnual
	}
	p := plans.Default()
	for product, token := range r.Products {
		if !positive(product) || strings.TrimSpace(token) == "" || strings.ContainsAny(token, "\r\n") {
			return invalidAnnual
		}
	}
	if len(r.WebhookSecrets) != 0 {
		if err := r.enableEvents(); err != nil {
			return err
		}
	}
	for key, a := range r.Offers {
		if a.URL != "" || r.Products[id(a.Product)] == "" {
			return invalidAnnual
		}
		a.URL = a.Base() + "sandbox=" + a.Sandbox + "&s_ctx_ts=" + a.Context
		if !a.Valid(key) || (!strings.HasPrefix(key, "pack.") && a.Devices != s.deviceLimit) {
			return invalidAnnual
		}
		r.Offers[key] = a
		p.Offers[key] = a.Offer
	}
	if p.Validate() != nil {
		return invalidAnnual
	}
	if err := migrations.SQLiteAnnual(s.db); err != nil {
		return err
	}
	s.annual = &r
	return nil
}
func (r *registry) list(p plans.Policy) map[string]plans.Listing {
	items := map[string]plans.Listing{}
	for key, a := range r.Offers {
		if a.Offer == p.Offers[key] {
			items[key] = a.Listing
		}
	}
	return items
}

func id(v int64) string { return strconv.FormatInt(v, 10) }
