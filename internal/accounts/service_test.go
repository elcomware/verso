package accounts

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/social-studio/internal/plans"

	_ "modernc.org/sqlite"
)

type mailbox map[string]string

func (m mailbox) Send(_ context.Context, email, code string) error { m[email] = code; return nil }

type fixture struct {
	t       *testing.T
	s       *service
	m       mailbox
	now     time.Time
	outage  bool
	owner   string
	license map[string]any
}

func setup(t *testing.T) *fixture {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	p, err := NewFreemius("22", "6, 7", "test-token", "", true)
	if err != nil {
		t.Fatal(err)
	}
	f := &fixture{t: t, m: mailbox{}, now: time.Now().UTC().Truncate(time.Second), owner: "alice@example.org", license: map[string]any{
		"id": "127", "plugin_id": 22, "plan_id": 7, "environment": 1, "is_cancelled": false, "expiration": nil, "user_id": "33", "secret_key": "test-purchase",
	}}
	p.(*freemius).client.Transport = f
	h, err := New(db, f.m, p)
	if err != nil {
		t.Fatal(err)
	}
	f.s = h.(*service)
	f.s.now = func() time.Time { return f.now }
	return f
}

func (f *fixture) RoundTrip(r *http.Request) (*http.Response, error) {
	if r.URL.Scheme != "https" || r.URL.Host != "api.freemius.com" || r.Header.Get("Authorization") != "Bearer test-token" || r.Method != "GET" {
		f.t.Fatal("unexpected provider request")
	}
	code := 200
	var data any
	switch r.URL.Path {
	case "/v1/products/22/licenses.json":
		if r.URL.Query().Get("search") == "" {
			f.t.Fatal("missing search")
		}
		data = map[string]any{"licenses": []any{f.license}}
	case "/v1/products/22/licenses/127.json":
		if strings.Contains(r.URL.RawQuery, "secret_key") || r.URL.Query().Get("search") != "" {
			f.t.Fatal("key requested on refresh")
		}
		data = f.license
	case "/v1/products/22/users/33.json":
		data = map[string]any{"id": 33, "email": f.owner}
	default:
		f.t.Fatal("unexpected provider route")
	}
	if f.outage {
		code = 503
	}
	raw, err := json.Marshal(data)
	if err != nil {
		f.t.Fatal(err)
	}
	return &http.Response{StatusCode: code, Body: io.NopCloser(strings.NewReader(string(raw)))}, nil
}

func (f *fixture) call(path, token, body string, want int) status {
	f.t.Helper()
	method := "POST"
	if path == "me" {
		method = "GET"
	}
	req := httptest.NewRequest(method, "/v1/"+path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	w := httptest.NewRecorder()
	f.s.ServeHTTP(w, req)
	var got status
	if w.Code != want || w.Header().Get("Cache-Control") != "no-store" || json.Unmarshal(w.Body.Bytes(), &got) != nil {
		f.t.Fatalf("%s expected %d, got %d", path, want, w.Code)
	}
	if want != 200 && got.Error == "" {
		f.t.Fatal("missing safe error")
	}
	if path != "auth/verify" && got.Token != "" {
		f.t.Fatal("unexpected token")
	}
	return got
}
func (f *fixture) login(email, device string) status {
	f.t.Helper()
	f.call("auth/request", "", fmt.Sprintf(`{"email":%q}`, email), 200)
	v := f.call("auth/verify", "", fmt.Sprintf(`{"email":%q,"code":%q,"device":%q}`, email, f.m[strings.ToLower(email)], device), 200)
	if len(v.AccountID) != 32 || len(v.Token) != 64 || v.Email != strings.ToLower(email) || !v.SessionExpiresAt.Equal(f.now.Add(30*24*time.Hour)) {
		f.t.Fatal("invalid identity")
	}
	return v
}

func TestSharedSubscription(t *testing.T) {
	f := setup(t)
	d := f.login("Alice@example.org", "Desktop")
	if d.Tier != "free" || !d.Configured || !d.Sandbox {
		t.Fatal("unexpected initial tier")
	}
	f.call("activate", d.Token, `{"key":"invalid","tier":"pro"}`, 400)
	f.call("activate", d.Token, `{"key":"test"}`, 422)
	const proof = `{"key":"test-purchase"}`
	if v := f.call("activate", d.Token, proof, 200); !v.Activated || v.Tier != "pro" {
		t.Fatal("activation failed")
	}
	w := f.login("alice@example.org", "Web")
	m := f.login("alice@example.org", "Phone")
	if w.AccountID != d.AccountID || m.AccountID != d.AccountID || m.Token == d.Token || w.Token == d.Token || m.Token == w.Token || w.Tier != "pro" || m.Tier != "pro" {
		t.Fatal("shared identity and restored entitlement required")
	}
	b := f.login("bob@example.org", "Other")
	if b.AccountID == d.AccountID || b.Tier != "free" {
		t.Fatal("cross-account grant")
	}
	f.call("activate", b.Token, proof, 422)
	f.owner = "bob@example.org"
	f.call("activate", b.Token, proof, 409)
	f.owner = "alice@example.org"
	f.call("logout", d.Token, "{}", 200)
	f.call("me", d.Token, "", 401)
	for _, token := range []string{m.Token, w.Token} {
		if v := f.call("me", token, "", 200); v.Tier != "pro" {
			t.Fatal("logout leaked across devices")
		}
	}
	f.outage = true
	f.call("me", w.Token, "", 503)
	if v := f.login("alice@example.org", "New"); v.Tier != "free" || v.Error == "" {
		t.Fatal("unchecked access")
	}
	f.outage = false
	for field, value := range map[string]any{"is_cancelled": true, "expiration": f.now.Format(time.DateTime), "plan_id": 10, "plugin_id": 42, "environment": 0, "id": "128"} {
		original := f.license[field]
		f.license[field] = value
		if v := f.call("me", m.Token, "", 200); v.Tier != "free" || !v.Activated {
			t.Fatalf("ignored change to %s", field)
		}
		f.license[field] = original
	}
	f.license["expiration"] = f.now.Add(time.Hour).Format(time.RFC3339)
	if v := f.call("me", w.Token, "", 200); v.Tier != "pro" || v.ExpiresAt == nil {
		t.Fatal("renewal not seen")
	}
	f.call("deactivate", w.Token, "{}", 200)
	if v := f.call("me", m.Token, "", 200); v.Tier != "free" || v.Activated {
		t.Fatal("unlink did not apply across devices")
	}
	f.now = m.SessionExpiresAt
	f.call("me", m.Token, "", 401)
}
func TestMailboxProof(t *testing.T) {
	f := setup(t)
	f.s.provider = nil
	const email = "alice@example.org"
	const req = `{"email":"alice@example.org"}`
	f.call("auth/request", "", `{"email":"a@b","email":"c@d"}`, 400)
	f.call("auth/request", "", req, 200)
	f.call("auth/request", "", req, 429)
	verify := func(e, code string, want int) status {
		return f.call("auth/verify", "", fmt.Sprintf(`{"email":%q,"code":%q,"device":"Desktop"}`, e, code), want)
	}
	verify("bob@example.org", f.m[email], 401)
	wrong := "00000000"
	if f.m[email] == wrong {
		wrong = "00000001"
	}
	for range 5 {
		verify(email, wrong, 401)
	}
	verify(email, f.m[email], 401)
	f.now = f.now.Add(time.Minute)
	f.call("auth/request", "", req, 200)
	f.now = f.now.Add(10 * time.Minute)
	verify(email, f.m[email], 401)
	f.call("auth/request", "", req, 200)
	v := verify(email, f.m[email], 200)
	verify(email, f.m[email], 401)
	f.call("activate", v.Token, `{"key":"test-purchase"}`, 503)
	f.call("me", "", "", 401)
}
func TestCheckout(t *testing.T) {
	for _, tc := range []struct {
		plan    string
		sandbox bool
	}{{"8", false}, {"7", true}} {
		if _, err := NewFreemius("22", "7", "test", tc.plan, tc.sandbox); err == nil {
			t.Fatal("unsafe checkout")
		}
	}
	f := setup(t)
	p, err := NewFreemius("22", "7", "test", "7", false)
	if err != nil {
		t.Fatal(err)
	}
	f.s.provider = p
	if s := f.login("alice@example.org", "Desktop"); s.Checkout != "https://checkout.freemius.com/product/22/plan/7/" || s.CheckoutTier != plans.Ultimate {
		t.Fatal("checkout missing")
	}
}

// Each device independently reads the current grant. A provider-side plan
// change must not consume a second seat or leave stale access on another host.
func TestVerifiedTierAcrossDevices(t *testing.T) {
	f := setup(t)
	ids := plans.IDs{Mini: "6, 7", Max: "8", Ultimate: "9", LegacyPro: "10"}
	p, err := NewFreemiusPlans("22", ids, "test-token", "", true)
	if err != nil {
		t.Fatal(err)
	}
	p.(*freemius).client.Transport = f
	f.s.provider = p
	d := f.login("alice@example.org", "Desktop")
	f.call("activate", d.Token, `{"key":"test-purchase","tier":"ultimate"}`, 400)
	if v := f.call("activate", d.Token, `{"key":"test-purchase"}`, 200); v.Tier != plans.Mini || v.Checkout != "" || v.CheckoutTier != "" {
		t.Fatalf("unexpected initial grant: %s", v.Tier)
	}
	phone := f.login("alice@example.org", "Android")
	web := f.login("alice@example.org", "Web")
	for _, tc := range []struct {
		id   int
		tier plans.Tier
	}{
		{6, plans.Mini}, {8, plans.Max}, {9, plans.Ultimate}, {10, plans.LegacyPro},
		{7, plans.Mini}, {11, plans.Free},
	} {
		f.license["plan_id"] = tc.id
		for _, client := range []status{d, phone, web} {
			v := f.call("me", client.Token, "", 200)
			if v.Tier != tc.tier || !v.Activated || v.AccountID != d.AccountID {
				t.Fatalf("plan %d resolved to %s, want %s", tc.id, v.Tier, tc.tier)
			}
		}
	}
}

func TestCheckoutTierMatchesConfiguredPlan(t *testing.T) {
	f := setup(t)
	p, err := NewFreemiusPlans("22", plans.IDs{Mini: "5", Max: "7", Ultimate: "9"}, "test-token", "7", false)
	if err != nil {
		t.Fatal(err)
	}
	f.s.provider = p
	v := f.login("alice@example.org", "Web")
	if v.CheckoutTier != plans.Max || v.Checkout != "https://checkout.freemius.com/product/22/plan/7/" || v.Tier != plans.Free {
		t.Fatal("a Max checkout must be labelled without authorizing the tier")
	}
}
