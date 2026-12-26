package accounts

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"
)

type testSale struct {
	f    *fixture
	mode string
	tier string
}

func (s *testSale) RoundTrip(r *http.Request) (*http.Response, error) {
	f := s.f
	if r.URL.Host != "api.freemius.com" || r.Method != "GET" || r.Header.Get("Authorization") != "Bearer private-test-token" {
		return nil, fmt.Errorf("unexpected request")
	}
	tier := s.tier
	if tier == "" {
		tier = "mini"
	}
	offer := f.s.annual.Offers[tier]
	ref, secret := "101", "plan-key"
	if strings.HasPrefix(r.URL.Path, "/v1/products/22/") {
		offer = f.s.annual.Offers["pack.The ritual"]
		ref, secret = "202", "pack-key"
		if s.mode == "pack outage" {
			return nil, fmt.Errorf("test outage")
		}
	} else if strings.HasPrefix(r.URL.Path, "/v1/products/23/") {
		offer = f.s.annual.Offers["pack.Product pulse"]
		ref, secret = "203", "second-pack-key"
	}
	path, ok := strings.CutPrefix(r.URL.Path, "/v1/products/"+id(offer.Product)+"/")
	if !ok {
		return nil, fmt.Errorf("wrong product route")
	}
	plan, price := offer.Plan, offer.Price
	now := f.now
	end := now.AddDate(1, 0, 0)
	if s.mode == "renew" && ref == "202" {
		end = end.Add(time.Hour)
	}
	if s.mode == "expire" && ref == "202" {
		end = now
	}
	if s.mode == "plan expiry" && ref == "101" {
		end = now
	}
	l := map[string]any{"id": ref, "user_id": 33, "plugin_id": offer.Product, "quota": offer.Devices, "plan_id": plan, "pricing_id": price, "environment": 1, "is_cancelled": false, "expiration": end.Format(time.DateTime)}
	switch s.mode {
	case "missing quota":
		delete(l, "quota")
	case "unlimited quota":
		l["quota"] = nil
	case "wrong quota":
		l["quota"] = 1
	case "wrong product":
		l["plugin_id"] = 99
	case "wrong price":
		l["pricing_id"] = 999
	case "live":
		l["environment"] = 0
	case "revoked":
		if ref == "202" {
			l["is_cancelled"] = true
		}
	case "lifetime":
		l["expiration"] = nil
	}
	if strings.HasPrefix(path, "licenses") && !strings.Contains(r.URL.Query().Get("fields"), "quota") {
		return nil, fmt.Errorf("quota missing")
	}
	var data any
	switch path {
	case "licenses.json":
		l["secret_key"] = secret
		data = map[string]any{"licenses": []any{l}}
	case "licenses/101.json", "licenses/202.json", "licenses/203.json":
		if strings.Contains(r.URL.RawQuery, "key") {
			return nil, fmt.Errorf("key used on refresh")
		}
		data = l
	case "users/33.json":
		data = map[string]any{"id": 33, "email": f.owner}
	case "payments.json":
		if r.URL.Query().Get("search_user_id") != "33" || r.URL.Query().Get("filter") != "all" {
			return nil, fmt.Errorf("missing payment scope")
		}
		var payments []any
		p := map[string]any{"plugin_id": offer.Product, "user_id": 33, "environment": 1, "currency": "usd", "id": "5" + ref, "subscription_id": "6" + ref, "type": "payment", "gross": float64(offer.AnnualMinor) / 100, "license_id": ref, "created": now.Add(-time.Hour).Format(time.DateTime), "plan_id": plan, "pricing_id": price}
		if s.mode == "underpaid" {
			p["gross"] = float64(offer.AnnualMinor-1) / 100
		}
		if s.mode == "old" {
			p["created"] = now.AddDate(-1, 0, 0).Format(time.DateTime)
		}
		if s.mode == "refund" && ref == "202" || s.mode == "plan refund" && ref == "101" {
			refund := map[string]any{"type": "refund", "bound_payment_id": "5" + ref}
			payments = append(payments, refund, refund)
		}
		if s.mode != "unpaid" {
			payments = append(payments, p)
		}
		data = map[string]any{"payments": payments}
	case "subscriptions/6101.json", "subscriptions/6202.json", "subscriptions/6203.json":
		sub := map[string]any{"id": "6" + ref, "license_id": ref, "plugin_id": offer.Product, "user_id": 33, "plan_id": plan, "pricing_id": price, "currency": "USD", "environment": 1, "billing_cycle": 12, "next_payment": nil, "canceled_at": now.Format(time.DateTime)}
		if s.mode == "monthly" {
			sub["billing_cycle"] = 1
		}
		if s.mode == "other licence" {
			sub["license_id"] = 999
		}
		data = sub
	default:
		return nil, fmt.Errorf("unexpected provider path")
	}
	raw, _ := json.Marshal(data)
	return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(string(raw)))}, nil
}
func TestAnnualLifecycle(t *testing.T) {
	f, _ := sandboxFixture(t)
	sale := &testSale{f: f}
	f.s.annual.transport = sale
	a := f.login(f.owner, "Web")
	const plan = `{"offer":"mini","key":"plan-key"}`
	const pack = `{"offer":"pack.The ritual","key":"pack-key"}`
	const name = "pack.The ritual"
	for _, mode := range []string{"missing quota", "unlimited quota", "wrong quota", "wrong product", "live", "wrong price", "lifetime", "monthly", "other licence", "underpaid", "unpaid", "old"} {
		sale.mode = mode
		f.call("activate", a.Token, plan, 422)
	}
	sale.mode = ""
	f.call("activate", a.Token, `{"offer":"max","key":"plan-key"}`, 422)
	f.call("activate", a.Token, `{"offer":"mini","key":"plan"}`, 422)
	f.call("activate", a.Token, `{"key":"plan-key"}`, 400)
	f.call("activate", f.login("other@example.org", "Web").Token, plan, 422)
	first := f.call("activate", a.Token, pack, 200)
	if first.Tier != "free" || first.Activated || !first.Packs[name].After(f.now) {
		t.Fatal("pack changed plan")
	}
	f.call("activate", a.Token, pack, 200)
	f.call("activate", a.Token, plan, 200)
	f.now = f.now.Add(2 * time.Minute)
	b := f.login(f.owner, "android")
	if b.Tier != "mini" || len(b.Packs) != 1 {
		t.Fatal("restore")
	}
	for _, mode := range []string{"expire", "revoked", "refund"} {
		sale.mode = mode
		st := f.call("me", b.Token, "", 200)
		if st.Tier != "mini" || len(st.Packs) != 0 {
			t.Fatal(mode)
		}
	}
	sale.mode = "renew"
	if st := f.call("me", b.Token, "", 200); !st.Packs[name].After(first.Packs[name]) {
		t.Fatal("renewal")
	}
	sale.mode = "plan expiry"
	if st := f.call("me", a.Token, "", 200); st.Tier != "free" || len(st.Packs) != 1 {
		t.Fatal("plan expiry removed pack")
	}
	sale.mode = ""
	if st := f.call("deactivate", a.Token, "{}", 200); st.Tier != "free" || len(st.Packs) != 1 {
		t.Fatal("unlink removed pack")
	}
	var n int
	if f.s.db.QueryRow("SELECT count(*) FROM annual_grants WHERE reference='202' AND terms NOT LIKE '%key%'").Scan(&n) != nil || n != 1 {
		t.Fatal("stored reference")
	}
}

func TestIndependentPackRecovery(t *testing.T) {
	f, _ := sandboxFixture(t)
	configureEvents(t, f)
	sale := &testSale{f: f}
	f.s.annual.transport = sale
	web := f.login(f.owner, "Web")
	const affected = "pack.The ritual"
	const other = "pack.Product pulse"
	for _, body := range []string{
		`{"offer":"mini","key":"plan-key"}`,
		`{"offer":"pack.The ritual","key":"pack-key"}`,
		`{"offer":"pack.Product pulse","key":"second-pack-key"}`,
	} {
		f.call("activate", web.Token, body, 200)
	}
	phone := f.login(f.owner, "android")
	if len(phone.Packs) != 2 || phone.ExpiresAt == nil || len(phone.PackIssues) > 0 {
		t.Fatal("missing initial purchases")
	}
	for _, tc := range []struct{ mode, reason string }{
		{"refund", "refund"}, {"refund", "refund"}, {"expire", "expired"}, {"revoked", "inactive"}, {"pack outage", "retry"},
	} {
		sale.mode = tc.mode
		if tc.mode == "refund" {
			deliverEvent(t, f.s, signedEvent(packEvent, "22", testPackSecret), 204)
		}
		for _, client := range []status{phone, web} {
			st := f.call("me", client.Token, "", 200)
			if st.Tier != "mini" || st.ExpiresAt == nil || !st.ExpiresAt.Equal(*phone.ExpiresAt) || len(st.Packs) != 1 || !st.Packs[other].Equal(phone.Packs[other]) {
				t.Fatal("unrelated access changed", tc.mode)
			}
			if len(st.PackIssues) != 1 || st.PackIssues[affected] != tc.reason || st.Annual[affected].Product != 0 {
				t.Fatal("missing issue or duplicate offer", tc.mode)
			}
		}
	}
	if otherAccount := f.login("guest@example.test", "Web"); len(otherAccount.PackIssues) != 0 || len(otherAccount.Packs) != 0 {
		t.Fatal("account detail crossed profiles")
	}
	sale.mode = "renew"
	st := f.call("me", phone.Token, "", 200)
	if len(st.PackIssues) != 0 || len(st.Packs) != 2 || !st.Packs[affected].After(phone.Packs[affected]) {
		t.Fatal("verified renewal did not restore original pack")
	}
}
