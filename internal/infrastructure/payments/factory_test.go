package payments

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func clearInstallation(t *testing.T) {
	t.Setenv("STUDIO_SUBSCRIPTION_GATEWAYS", "")
	t.Helper()
	for _, key := range []string{"PRODUCT_ID", "MINI_PLAN_IDS", "MAX_PLAN_IDS", "ULTIMATE_PLAN_IDS", "PRO_PLAN_IDS", "CHECKOUT_PLAN_ID", "PACKS", "SANDBOX"} {
		t.Setenv("STUDIO_FREEMIUS_"+key, "")
	}
}

func TestSelectProvider(t *testing.T) {
	for _, tc := range []struct {
		mode, product       string
		configured, invalid bool
	}{
		{"", "", false, false}, {"auto", "42", true, false}, {"freemius", "", false, true}, {"freemius", "42", true, false},
		{"off", "", false, false}, {"off", "42", false, true}, {"other", "42", false, true},
	} {
		t.Run(tc.mode+"-"+tc.product, func(t *testing.T) {
			clearInstallation(t)
			t.Setenv("STUDIO_PAYMENTS", tc.mode)
			t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", tc.product)
			p, err := New()
			if tc.invalid {
				if err == nil || p != nil {
					t.Fatal("accepted conflicting provider settings")
				}
				return
			}
			if err != nil || p == nil || p.Configured() != tc.configured {
				t.Fatalf("wrong provider selection: %v", err)
			}
		})
	}
}
func TestOffNeverExposesCheckout(t *testing.T) {
	clearInstallation(t)
	t.Setenv("STUDIO_PAYMENTS", "off")
	p, err := New()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("STUDIO_FREEMIUS_PACKS", "invalid")
	if _, err := New(); err == nil {
		t.Fatal("ignored conflicting pack offers")
	}
	t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", "42")
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "false")
	if p.Configured() {
		t.Fatal("enabled after initialization")
	}
	mux := http.NewServeMux()
	if access, err := p.Mount(mux, nil, true); err == nil || access != nil {
		t.Fatal("unexpected activation")
	}
	if err := p.Catalogue(mux, true, "linux"); err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, httptest.NewRequest("GET", "/api/pack-catalog", nil))
	if w.Code != http.StatusOK || strings.TrimSpace(w.Body.String()) != "[]" {
		t.Fatal("disabled catalogue offered a pack")
	}
}
