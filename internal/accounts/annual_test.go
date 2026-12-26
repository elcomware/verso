package accounts

import (
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/plans"
)

func sandboxFixture(t *testing.T) (*fixture, plans.Policy) {
	f := setup(t)
	f.s.provider = nil
	p := plans.Default()
	r := registry{Products: map[string]string{"22": "private-test-token"}, Offers: map[string]approval{}}
	for i, key := range []string{"mini", "max", "ultimate", "pack.Product pulse", "pack.The ritual"} {
		o := plans.Offer{Product: 22, Plan: int64(7 + i), Price: int64(15 + i), AnnualMinor: 3500, Currency: "USD"}
		p.Offers[key] = o
		r.Offers[key] = approval{Listing: plans.Listing{Offer: o, ContentsFR: "Exemple", UsesFR: "Modification", RefundFR: "Test uniquement", Contents: "Example", Uses: "Personal", Refund: "Test refund", Channel: "Web"}, Sandbox: strings.Repeat("a", 32), Context: "123"}
	}
	b, _ := json.Marshal(r)
	path := t.TempDir() + "/terms"
	for _, bad := range []string{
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
