package gateways

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/domain/plans"
)

func TestPublicPrices(t *testing.T) {
	if got, err := PublicPrices(""); err != nil || len(got) != 0 {
		t.Fatalf("missing configuration must not publish prices: %v", err)
	}
	path := filepath.Join(t.TempDir(), "prices.json")
	if _, err := PublicPrices(path); err == nil {
		t.Fatal("accepted a missing price file")
	}
	write := func(data string) {
		t.Helper()
		if err := os.WriteFile(path, []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
	}
	const row = `{"currency":"EUR","annualMinor":12345}`
	const valid = `{"mini":` + row + `}`
	write(valid)
	prices, err := PublicPrices(path)
	if err != nil || len(prices) != 1 || prices[plans.Mini] != (PublicPrice{Currency: "EUR", AnnualMinor: 12345}) {
		t.Fatalf("public total lost: %v %v", prices, err)
	}
	write("{}")
	if got, err := PublicPrices(path); err != nil || len(got) != 0 {
		t.Fatalf("empty prices: %v", err)
	}
	for _, bad := range []string{
		valid + valid, valid + strings.Repeat(" ", 8192), "null",
		`{"Mini":` + row + `}`, `{"pro":` + row + `}`, `{"free":` + row + `}`,
		`{"mini":` + row + `,"mini":` + row + `}`, `{"mini":` + row + `,"max":null}`,
		`{"mini":{"currency":"USD"}}`, `{"max":{"annualMinor":100}}`,
	} {
		write(bad)
		if got, err := PublicPrices(path); err == nil || got != nil {
			t.Fatal("accepted invalid price file")
		}
	}
	for _, value := range []string{"0", "-5", "1.5", "null", "9007199254740992", `"3"`, `100,"token":"secret"`, `3,"annualMinor":5`, `4,"currency":"GBP"`} {
		write(strings.Replace(valid, "12345", value, 1))
		if got, err := PublicPrices(path); err == nil || got != nil {
			t.Fatal("accepted invalid or duplicate field")
		}
	}
	write(strings.Replace(valid, "EUR", "unknown", 1))
	if _, err := PublicPrices(path); err == nil {
		t.Fatal("accepted unknown currency")
	}
}
