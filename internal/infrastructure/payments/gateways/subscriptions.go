// Package gateways resolves operator-selected subscription offers at startup.
// The gateway file never supplies a URL, credential, price or entitlement.
package gateways

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"strconv"

	"github.com/elcomware/verso/internal/domain/plans"
)

const Environment = "STUDIO_SUBSCRIPTION_GATEWAYS"

var invalid = errors.New("check STUDIO_SUBSCRIPTION_GATEWAYS: expected unique paid tiers and production Freemius IDs matching the configured plans")

// Read exact field names once. A repeated enabled flag must never accidentally
// switch a disabled offer on, even if the two spellings differ only by case.
func object(d *json.Decoder, read func(string) bool) bool {
	if t, err := d.Token(); err != nil || t != json.Delim('{') {
		return false
	}
	seen := map[string]bool{}
	for d.More() {
		k, err := d.Token()
		key, ok := k.(string)
		if err != nil || !ok || seen[key] || !read(key) {
			return false
		}
		seen[key] = true
	}
	t, err := d.Token()
	return err == nil && t == json.Delim('}')
}

// Load cross-checks each enabled offer with the same mapping that verifies
// purchases. Declaring a plan in this file alone can never grant access.
func Load(path, product string, mapping map[string]plans.Tier, production bool, legacyTier plans.Tier, legacyURL string) (map[plans.Tier]string, error) {
	if path == "" {
		return nil, nil
	}
	routes := make(map[plans.Tier]string)
	valid := readFile(path, func(d *json.Decoder, key string) bool {
		tier := plans.Tier(key)
		if !tier.Paid() || tier.Public() != tier {
			return false
		}
		var provider string
		var p, id int64
		var enabled *bool
		ok := object(d, func(field string) bool {
			switch field {
			case "provider":
				return d.Decode(&provider) == nil
			case "product":
				return d.Decode(&p) == nil
			case "plan":
				return d.Decode(&id) == nil
			case "enabled":
				return d.Decode(&enabled) == nil
			}
			return false
		})
		if !ok || provider != "freemius" || p <= 0 || id <= 0 || enabled == nil {
			return false
		}
		if !*enabled {
			return true
		}
		if !production || strconv.FormatInt(p, 10) != product || mapping[strconv.FormatInt(id, 10)].Public() != tier {
			return false
		}
		url := fmt.Sprintf("https://checkout.freemius.com/product/%d/plan/%d/", p, id)
		if legacyTier.Public() == tier && legacyURL != url {
			return false
		}
		routes[tier] = url
		return true
	})
	if !valid {
		return nil, invalid
	}
	return routes, nil
}

// Both operator files use exact keys and one bounded JSON object.
func readFile(path string, read func(*json.Decoder, string) bool) bool {
	f, err := os.Open(path)
	if err != nil {
		return false
	}
	defer f.Close()
	const limit = 8192
	if info, err := f.Stat(); err != nil || !info.Mode().IsRegular() || info.Size() > limit {
		return false
	}
	r := &io.LimitedReader{R: f, N: limit + 1}
	d := json.NewDecoder(r)
	return object(d, func(k string) bool { return read(d, k) }) && d.Decode(new(any)) == io.EOF && r.N > 0
}
