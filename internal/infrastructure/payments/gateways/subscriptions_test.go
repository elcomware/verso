package gateways

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/domain/plans"
)

func TestReleaseGatewayTemplate(t *testing.T) {
	const root = "../../../../"
	const file = root + "packaging/release/subscription-gateways.json"
	data, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	drafts, err := os.ReadFile(root + "docs/freemius-drafts.json")
	if err != nil {
		t.Fatal(err)
	}
	var expected map[plans.Tier]struct{ Product, Plan int64 }
	if err = json.Unmarshal(drafts, &expected); err != nil {
		t.Fatal(err)
	}
	mapping := map[string]plans.Tier{}
	for tier, item := range expected {
		mapping[strconv.FormatInt(item.Plan, 10)] = tier
	}
	off, err := Load(file, "51113", mapping, true, "", "")
	if err != nil || len(off) != 0 {
		t.Fatalf("template must ship disabled: %v", err)
	}
	path := filepath.Join(t.TempDir(), "routes.json")
	if err = os.WriteFile(path, []byte(strings.ReplaceAll(string(data), "false", "true")), 0600); err != nil {
		t.Fatal(err)
	}
	on, err := Load(path, "51113", mapping, true, "", "")
	if err != nil || len(on) != 3 {
		t.Fatalf("three paid routes expected: %v", err)
	}
	for tier, item := range expected {
		want := "https://checkout.freemius.com/product/" + strconv.FormatInt(item.Product, 10) + "/plan/" + strconv.FormatInt(item.Plan, 10) + "/"
		if on[tier] != want {
			t.Fatal("draft mismatch", tier)
		}
	}
}

func TestRejectInvalidGateway(t *testing.T) {
	const route = `{"mini":{"provider":"freemius","product":22,"plan":7,"enabled":true}}`
	mapping := map[string]plans.Tier{"7": plans.Mini, "8": plans.Max}
	path := filepath.Join(t.TempDir(), "routes.json")
	write := func(data string) {
		if err := os.WriteFile(path, []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
	}
	for _, bad := range []string{
		route + route, strings.Replace(route, "22", "21", 1), strings.Replace(route, "7", "8", 1),
		strings.Replace(route, "7", "17", 1), strings.Replace(route, "mini", "free", 1), strings.Replace(route, "mini", "pro", 1),
		strings.Replace(route, "true", `false,"enabled":true`, 1), strings.Replace(route, "true", `true,"url":"https://example.org"`, 1),
		strings.Replace(route, "true", "null", 1), strings.Replace(route, "freemius", "other", 1),
		route[:len(route)-1] + "," + route[1:], route + strings.Repeat(" ", 8192),
	} {
		write(bad)
		if _, err := Load(path, "22", mapping, true, "", ""); err == nil {
			t.Fatal("accepted invalid route")
		}
	}
	write(route)
	if _, err := Load(path, "22", mapping, false, "", ""); err == nil {
		t.Fatal("preview route")
	}
	if _, err := Load(path, "22", mapping, true, plans.Mini, "https://checkout.freemius.com/product/22/plan/88/"); err == nil {
		t.Fatal("conflicting legacy tier")
	}
}
