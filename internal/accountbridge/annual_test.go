package accountbridge

import (
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/social-studio/internal/plans"
)

func TestAnnualChannels(t *testing.T) {
	s := session{AccountID: strings.Repeat("a", 32), Email: "a@test.example", Token: "abc", Expiry: time.Now().Add(time.Hour)}
	l := plans.Listing{Offer: plans.Offer{Product: 12, Plan: 14, Price: 20, Currency: "USD", AnnualMinor: 3500}, Contents: "Examples", Uses: "Edit", Refund: "Test", Channel: "Web"}
	l.URL = l.Base() + "sandbox=" + strings.Repeat("a", 32) + "&s_ctx_ts=123"
	for _, test := range []struct {
		device                            string
		mobile, commercial, sandbox, want bool
	}{
		{"Web", false, false, true, true}, {"linux", false, false, true, false}, {"Web", true, false, true, false}, {"Web", false, true, true, false}, {"Web", false, false, false, false},
	} {
		b := bridge{config: Config{Device: test.device, Mobile: test.mobile, Commercial: test.commercial}, active: &workspace{session: s}}
		v := result{AccountID: s.AccountID, Matrix: plans.Default().Matrix, Tier: plans.Free, Sandbox: test.sandbox, Annual: map[string]plans.Listing{"mini": l, "pack.Studio collection": l}}
		w := httptest.NewRecorder()
		b.report(w, v, "")
		if strings.Contains(w.Body.String(), `"annual"`) != test.want || strings.Count(w.Body.String(), "checkout.freemius.com") > 1 {
			t.Fatal(test)
		}
	}
}
