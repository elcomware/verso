package freemius

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPackCatalog(t *testing.T) {
	const full = `[{"name":"Set","version":"1","product":42,"plan":6,"price":"USD 25","contents":"Eight posters","uses":"Designs","ownership":"Single licence","refund":"Example terms","delivery":"Example fulfilment","channels":["Web","linux"]}]`
	if allowCheckout {
		for _, raw := range []string{`[{"name":"Set","product":0,"plan":2}]`, `[{"name":"Set","product":1,"plan":2,"url":"https://example.org"}]`, `[] []`, `[{"name":"A","product":42,"plan":6},{"name":"B","product":42,"plan":6}]`} {
			if MountCatalog(http.NewServeMux(), raw, "Web") == nil {
				t.Fatal("invalid catalog accepted")
			}
		}
	}
	for _, p := range []struct {
		raw, channel string
		visible      bool
	}{
		{full, "Web", true}, {full, "linux", true}, {full, "darwin", false}, {full, "android", false}, {full, "ios", false},
		{strings.ReplaceAll(full, "Web", "android"), "android", false},
		{strings.ReplaceAll(full, "Example terms", " "), "Web", false},
		{`[{"name":"Old","product":42,"plan":6}]`, "Web", false},
	} {
		mux := http.NewServeMux()
		if err := MountCatalog(mux, p.raw, p.channel); err != nil {
			t.Fatal(err)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", "/api/pack-catalog", nil))
		body := strings.TrimSpace(w.Body.String())
		if w.Code != 200 || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal(w.Code)
		}
		if !allowCheckout || !p.visible {
			if body != "[]" {
				t.Fatal(p.channel, body)
			}
		} else if !strings.Contains(body, "https://checkout.freemius.com/product/42/plan/6/") || !strings.Contains(body, "USD 25") || strings.Contains(body, "channels") {
			t.Fatal(body)
		}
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
