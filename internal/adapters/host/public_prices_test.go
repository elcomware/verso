//go:build server

package host

import (
	"maps"
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"testing/fstest"

	"github.com/elcomware/verso/internal/infrastructure/payments/gateways"
)

func TestWebPublicPrices(t *testing.T) {
	t.Setenv("STUDIO_ACCOUNT_URL", "")
	t.Setenv("STUDIO_PUBLIC_PRICES", "")
	guest, _ := openWebStudio(t, t.TempDir())
	get := func(h http.Handler) map[string]gateways.PublicPrice {
		t.Helper()
		response := serveWeb(t, h, browserRequest("GET", "/api/billing", ""), 200)
		status := readAPI[struct {
			Tier       string                          `json:"tier"`
			Prices     map[string]gateways.PublicPrice `json:"publicPrices"`
			Checkout   string                          `json:"checkout"`
			Checkouts  map[string]string               `json:"checkouts"`
			Configured bool                            `json:"configured"`
		}](t, response)
		if status.Tier != "free" || status.Configured || len(status.Checkouts) != 0 || status.Checkout != "" {
			t.Fatal("display-only prices changed access or started checkout")
		}
		if response.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("lost billing cache controls")
		}
		return status.Prices
	}
	if get(guest) != nil {
		t.Fatal("unpublished prices exposed")
	}
	path := filepath.Join(t.TempDir(), "prices.json")
	const data = `{"mini":{"currency":"USD","annualMinor":12345},"ultimate":{"currency":"GBP","annualMinor":24500}}`
	if err := os.WriteFile(path, []byte(data), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("STUDIO_PUBLIC_PRICES", path)
	web, _ := openWebStudio(t, t.TempDir())
	want := map[string]gateways.PublicPrice{"mini": {Currency: "USD", AnnualMinor: 12345}, "ultimate": {Currency: "GBP", AnnualMinor: 24500}}
	if got := get(web); !maps.Equal(got, want) {
		t.Fatalf("unexpected public prices %v", got)
	}
	t.Setenv("STUDIO_PUBLIC_PRICES", path+".missing")
	if _, stop, err := fixtureHost().studioHandler(t.TempDir()); err == nil {
		stop()
		t.Fatal("ignored misconfigured price file")
	}
	root := fstest.MapFS{"features.json": {Data: []byte(`{"disabled":["plans"]}`)}}
	h, stop, err := fixtureHost().studioRelease(t.TempDir(), root)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	if get(h) != nil {
		t.Fatal("plans removed but prices still published")
	}
}
