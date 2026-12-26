package billing

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPackCatalog(t *testing.T) {
	for _, raw := range []string{`[{"name":"Set","product":0,"plan":2}]`, `[{"name":"Set","product":1,"plan":2,"url":"https://example.org"}]`, `[] []`} {
		if MountCatalog(http.NewServeMux(), raw) == nil {
			t.Fatal("invalid catalog accepted")
		}
	}
	mux := http.NewServeMux()
	if err := MountCatalog(mux, `[{"name":"Set","product":42,"plan":6}]`); err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, httptest.NewRequest("GET", "/api/pack-catalog", nil))
	if w.Code != 200 || !strings.Contains(w.Body.String(), "https://checkout.freemius.com/product/42/plan/6/") {
		t.Fatal(w.Body.String())
	}
}

func TestCheckoutOnlyForDirectProductionPlan(t *testing.T) {
	t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", "12")
	t.Setenv("STUDIO_FREEMIUS_PRO_PLAN_IDS", "4,7")
	t.Setenv("STUDIO_FREEMIUS_STORAGE_KEY", "")
	t.Setenv("STUDIO_FREEMIUS_CHECKOUT_PLAN_ID", "4")
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "true")
	if _, _, err := settings(); err == nil {
		t.Fatal("checkout offered to sandbox")
	}
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "false")
	config, _, err := settings()
	if allowCheckout && (err != nil || config.checkout != "https://checkout.freemius.com/product/12/plan/4/" || config.checkoutTier != "ultimate") {
		t.Fatal(config.checkout, err)
	}
	if !allowCheckout && err == nil {
		t.Fatal("unexpected direct checkout in preview")
	}
	t.Setenv("STUDIO_FREEMIUS_CHECKOUT_PLAN_ID", "42")
	if _, _, err := settings(); err == nil {
		t.Fatal("plan not in the allowed set")
	}
}
