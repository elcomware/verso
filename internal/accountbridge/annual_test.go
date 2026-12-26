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
	l := plans.Listing{Devices: 3, Offer: plans.Offer{Product: 12, Plan: 14, Price: 20, Currency: "USD", AnnualMinor: 3500}, ContentsFR: "Exemple", UsesFR: "Modification", RefundFR: "Test uniquement", Contents: "Examples", Uses: "Edit", Refund: "Test", Channel: "Web"}
	l.URL = l.Base() + "sandbox=" + strings.Repeat("a", 32) + "&s_ctx_ts=123"
	pack := l
	pack.Devices = 0
	pack.URL = pack.Base() + "sandbox=" + strings.Repeat("a", 32) + "&s_ctx_ts=123"
	mismatch := l
	mismatch.Devices = 2
	mismatch.URL = mismatch.Base() + "sandbox=" + strings.Repeat("a", 32) + "&s_ctx_ts=123"
	if !pack.Valid("pack.Studio collection") || !mismatch.Valid("max") {
		t.Fatal("invalid fixture")
	}
	for _, test := range []struct {
		device                            string
		mobile, commercial, sandbox, want bool
	}{
		{"Web", false, false, true, true}, {"linux", false, false, true, false}, {"Web", true, false, true, false}, {"Web", false, true, true, false}, {"Web", false, false, false, false},
	} {
		b := bridge{config: Config{Device: test.device, Mobile: test.mobile, Commercial: test.commercial}, active: &workspace{session: s}}
		v := result{DeviceLimit: 3, AccountID: s.AccountID, Matrix: plans.Default().Matrix, Tier: plans.Free, Sandbox: test.sandbox, Annual: map[string]plans.Listing{"mini": l, "max": mismatch, "pack.Studio collection": pack}}
		w := httptest.NewRecorder()
		b.report(w, v, "")
		if strings.Contains(w.Body.String(), `"annual"`) != test.want || strings.Count(w.Body.String(), "checkout.freemius.com") > 1 || strings.Contains(w.Body.String(), "/licenses/3/") != test.want {
			t.Fatal(test)
		}
	}
}

func TestPackOnlyLease(t *testing.T) {
	now := time.Now()
	s := session{AccountID: strings.Repeat("a", 32), Email: "a@test.example", Token: "abc", Expiry: now.Add(time.Hour)}
	expiry := now.Add(time.Minute)
	v := result{AccountID: s.AccountID, Email: s.Email, SessionExpiry: s.Expiry, Configured: true, Activated: true, Tier: plans.Max, Expires: &expiry, Version: 1, Matrix: plans.Default().Matrix, AnnualMode: true,
		Packs: map[string]time.Time{"pack.Product pulse": now.Add(time.Hour), "publish.now": now.Add(time.Hour), "pack.Unknown": now.Add(time.Hour), "pack.The ritual": now}}
	var l editorLease
	l.remember(v, now)
	if held := l.offline(s, expiry); held.Activated || held.Tier != plans.Free || len(held.Packs) != 1 || !held.Packs["pack.Product pulse"].Equal(now.Add(15*time.Minute)) {
		t.Fatal("independent pack lease")
	}
	if len(l.offline(s, now.Add(15*time.Minute)).Packs) != 0 {
		t.Fatal("stale pack")
	}
}

func TestPackIssueFiltering(t *testing.T) {
	now := time.Now()
	s := session{AccountID: strings.Repeat("a", 32), Email: "user@example.test", Token: "fake", Expiry: now.Add(time.Hour)}
	v := result{AccountID: s.AccountID, Email: s.Email, SessionExpiry: s.Expiry, Configured: true, Tier: plans.Free, Version: 1, Matrix: plans.Default().Matrix, AnnualMode: true,
		Packs:      map[string]time.Time{"pack.Product pulse": now.Add(time.Hour)},
		PackIssues: map[string]string{"pack.The ritual": "refund", "pack.Product pulse": "expired", "pack.Studio collection": "raw text", "pack.Unknown": "retry", "publish.now": "inactive"}}
	if issues := v.packIssues(now); len(issues) != 1 || issues["pack.The ritual"] != "refund" {
		t.Fatal("unfiltered status")
	}
	b := bridge{active: &workspace{session: s}}
	for _, id := range []string{s.AccountID, strings.Repeat("b", 32)} {
		v.AccountID = id
		w := httptest.NewRecorder()
		b.report(w, v, "")
		if strings.Contains(w.Body.String(), `"packIssues":{"pack.The ritual":"refund"}`) != (id == s.AccountID) {
			t.Fatal("missing notice or crossed account")
		}
	}
}
