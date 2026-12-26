package accounts

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/plans"
)

func readDraftFixtures(p *plans.Policy) error {
	raw, err := os.ReadFile("../../docs/freemius-drafts.json")
	if err != nil {
		return err
	}
	var drafts map[string]plans.DraftIDs
	if err = json.Unmarshal(raw, &drafts); err != nil {
		return err
	}
	raw, err = os.ReadFile("testdata/annual-simulation.json")
	if err != nil {
		return err
	}
	var terms map[string]plans.Listing
	if err = json.Unmarshal(raw, &terms); err != nil {
		return err
	}
	for _, key := range []string{"mini", "max", "ultimate"} {
		d, l := drafts[key], terms[key]
		if !d.Valid(key) || l.Devices != 3 {
			return fmt.Errorf("invalid fixture for %s", key)
		}
		o := l.Offer
		o.Product, o.Plan = d.Product, d.Plan
		p.Offers[key] = o
	}
	return p.Validate()
}

func sandboxFixture(t *testing.T) (*fixture, plans.Policy) {
	f := setup(t)
	f.s.provider = nil
	p := plans.Default()
	// Join the private dashboard identifiers to test-only amounts. Never
	// configure a real provider transport in this fixture.
	if err := readDraftFixtures(&p); err != nil {
		t.Fatal(err)
	}
	r := registry{Products: map[string]string{}, Offers: map[string]approval{}}
	for i, key := range []string{"mini", "max", "ultimate", "pack.Product pulse", "pack.The ritual"} {
		o := p.Offers[key]
		devices := f.s.deviceLimit
		if strings.HasPrefix(key, "pack.") {
			o = plans.Offer{Product: 22, Plan: int64(7 + i), Price: int64(15 + i), AnnualMinor: 3500, Currency: "USD"}
			if key == "pack.Product pulse" {
				o.Product = 23
			}
			p.Offers[key] = o
			devices = 0
		}
		r.Products[id(o.Product)] = "private-test-token"
		r.Offers[key] = approval{Listing: plans.Listing{Devices: devices, Offer: o, ContentsFR: "Exemple", UsesFR: "Modification", RefundFR: "Test uniquement", Contents: "Example", Uses: "Personal", Refund: "Test refund", Channel: "Web"}, Sandbox: strings.Repeat("a", 32), Context: "123"}
	}
	b, _ := json.Marshal(r)
	path := t.TempDir() + "/terms"
	for _, bad := range []string{
		strings.Replace(string(b), `"devices":3`, `"devices":1`, 1),
		strings.Replace(string(b), `"devices":3`, `"devices":0`, 1),
		strings.Replace(string(b), "Web", "android", 1), strings.Replace(string(b), "USD", "XYZ", 1),
		strings.Replace(string(b), "Personal", " ", 1), strings.Replace(string(b), "123", "123&redirect=1", 1),
		strings.Replace(string(b), `"url":""`, `"url":"https://example.org"`, 1),
		strings.Replace(string(b), `"products":`, `"products":{},"products":`, 1),
		string(b) + "{}",
	} {
		if err := os.WriteFile(path, []byte(bad), 0600); err != nil {
			t.Fatal(err)
		}
		if WithAnnualSandbox(f.s, path, true) == nil {
			t.Fatal("accepted invalid terms")
		}
	}
	if err := os.WriteFile(path, b, 0600); err != nil {
		t.Fatal(err)
	}
	if WithAnnualSandbox(f.s, path, false) == nil {
		t.Fatal("production")
	}
	if err := WithAnnualSandbox(f.s, path, true); err != nil {
		t.Fatal(err)
	}
	data, _ := json.Marshal(p)
	if _, err := f.s.db.Exec("UPDATE plan_revisions SET snapshot=?", string(data)); err != nil {
		t.Fatal(err)
	}
	return f, p
}

func TestAnnualTerms(t *testing.T) {
	f, p := sandboxFixture(t)
	a := f.login(f.owner, "Web")
	st := f.call("me", a.Token, "", 200)
	if !st.Sandbox || len(st.Annual) != 5 || st.Tier != plans.Free || st.Activated {
		t.Fatal("unexpected test offers")
	}
	for key, row := range st.Annual {
		if row.Offer != p.Offers[key] || !row.Valid(key) {
			t.Fatal("wrong destination")
		}
	}
	b, _ := json.Marshal(st)
	if strings.Contains(string(b), "private-test-token") {
		t.Fatal("token disclosed")
	}
	delete(p.Offers, "ultimate")
	o := p.Offers["mini"]
	o.AnnualMinor++
	p.Offers["mini"] = o
	if len(f.s.annual.list(p)) != 3 {
		t.Fatal("stale terms")
	}
}

// This is a local contract test. No checkout or message leaves the process.
func TestStudioAnnualPlanMatrix(t *testing.T) {
	for _, entry := range []struct {
		tier         string
		plan, amount int64
	}{{"mini", 90758, 9900}, {"max", 90760, 24900}, {"ultimate", 90761, 54900}} {
		t.Run(entry.tier, func(t *testing.T) {
			f, _ := sandboxFixture(t)
			sale := &testSale{f: f, tier: entry.tier}
			f.s.annual.transport = sale
			a := f.login(f.owner, "Web")
			l := a.Annual[entry.tier]
			expected := fmt.Sprintf("https://checkout.freemius.com/product/51113/plan/%d/licenses/3/currency/usd/?billing_cycle=12&", entry.plan)
			if a.Activated || a.Tier != plans.Free || l.Base() != expected || !l.Valid(entry.tier) || l.AnnualMinor != entry.amount || l.Devices != 3 {
				t.Fatal("wrong offer or grant before proof")
			}
			body := fmt.Sprintf(`{"offer":%q,"key":"plan-key"}`, entry.tier)
			for _, key := range []string{"mini", "max", "ultimate"} {
				if key != entry.tier {
					f.call("activate", a.Token, fmt.Sprintf(`{"offer":%q,"key":"plan-key"}`, key), 422)
				}
			}
			for _, mode := range []string{"live", "monthly", "unlimited quota", "wrong quota", "missing quota", "wrong price", "underpaid", "unpaid", "plan refund"} {
				sale.mode = mode
				f.call("activate", a.Token, body, 422)
			}
			sale.mode = ""
			activated := f.call("activate", a.Token, body, 200)
			mobile := f.login(f.owner, "android")
			desktop := f.login(f.owner, "linux")
			for _, d := range []status{activated, mobile, desktop} {
				if string(d.Tier) != entry.tier || !d.Activated || d.AccountID != a.AccountID || d.DeviceLimit != 3 || d.ExpiresAt == nil {
					t.Fatal("wrong restored plan")
				}
			}
			if desktop.DevicesUsed != 3 {
				t.Fatal("expected three installations")
			}
			f.call("auth/request", "", fmt.Sprintf(`{"email":%q}`, f.owner), 200)
			f.call("auth/verify", "", fmt.Sprintf(`{"email":%q,"code":%q,"device":"fourth"}`, f.owner, f.m[f.owner]), 423)
			for _, mode := range []string{"wrong quota", "plan refund", "plan expiry"} {
				sale.mode = mode
				if got := f.call("me", desktop.Token, "", 200); got.Tier != plans.Free {
					t.Fatalf("%s retained paid access", mode)
				}
			}
			sale.mode = ""
			if got := f.call("me", mobile.Token, "", 200); string(got.Tier) != entry.tier {
				t.Fatal("restore failed")
			}
		})
	}
}
