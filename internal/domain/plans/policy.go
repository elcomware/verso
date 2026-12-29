package plans

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"regexp"
	"slices"
	"strings"

	"github.com/elcomware/verso/internal/domain/video"
)

// Rules are exact decisions, never inferred from a tier's display order.
// Binary keys use 0/1. Positive quotas have explicit, bounded domains.
type Rules map[string]int
type Matrix map[Tier]Rules
type Source func(context.Context) Rules

// DraftIDs are operator suggestions. They cannot express a listing or grant.
type DraftIDs struct {
	Product int64 `json:"product"`
	Plan    int64 `json:"plan"`
}

func (d DraftIDs) Valid(key string) bool {
	name, pack := strings.CutPrefix(key, "pack.")
	known := slices.Contains([]string{"mini", "max", "ultimate"}, key) || pack && KnownPack(name)
	return known && validNumber(d.Product) && validNumber(d.Plan)
}
func validNumber(n int64) bool { return n > 0 && n <= 9007199254740991 }

type Offer struct {
	Product     int64  `json:"product"`
	Plan        int64  `json:"plan"`
	Price       int64  `json:"price"`
	AnnualMinor int64  `json:"annualMinor"`
	Currency    string `json:"currency"`
}
type Policy struct {
	Matrix Matrix           `json:"matrix"`
	Offers map[string]Offer `json:"offers"`
}

var tiers = []Tier{Free, Mini, Max, Ultimate}

const (
	violetGrid    = "Violet Grid"
	coralNoir     = "Coral Noir"
	processStudio = "Process Studio"
)

// KnownPack validates an unprefixed pack name. It does not grant access.
func KnownPack(name string) bool {
	_, ok := packDefaults[name]
	return ok
}

var limits = map[string]int{"pages": 20, "video.scenes": video.MaxScenes, "projects": 100000, "queue": 10000, "export.pages": 20}
var currency = regexp.MustCompile("^[A-Z]{3}$")

func (r Rules) Allow(channel string, auto, later bool) bool {
	if !r.Enabled("network."+channel) || later && !r.Enabled("publish.schedule") {
		return false
	}
	if !auto {
		return r.Enabled("publish.manual")
	}
	if later {
		return r.Enabled("publish.automatic")
	}
	return r.Enabled("publish.now")
}

func (p Policy) Validate() error {
	if len(p.Matrix) != len(tiers) || p.Offers == nil {
		return errors.New("include all four plans and an offer list")
	}
	for _, t := range tiers {
		r := p.Matrix[t]
		if len(r) != len(defaults[t]) {
			return fmt.Errorf("%s: incomplete plan", t)
		}
		for k := range defaults[t] {
			v, ok := r[k]
			lo, hi := 0, 1
			if max, quota := limits[k]; quota {
				lo, hi = 1, max
			}
			if !ok || v < lo || v > hi {
				return fmt.Errorf("%s: check %s (%d–%d)", t, k, lo, hi)
			}
		}
		if r["export.pages"] > r["pages"] || r["publish.automatic"] > r["publish.schedule"] {
			return fmt.Errorf("%s: check export pages or scheduled posting", t)
		}
		if r["export.png"]+r["export.jpg"]+r["export.webp"] == 0 {
			return fmt.Errorf("%s: keep at least one still image format", t)
		}
		if t == Free && (r["pages"] < 5 || r["export.pages"] < 5 || r["publish.manual"] != 1 || r["export.png"] != 1 || r["pack.Studio collection"] != 1) {
			return errors.New("keep five Free pages, PNG, manual handoff and Studio collection")
		}
		networks := 0
		for k, v := range r {
			if strings.HasPrefix(k, "network.") {
				networks += v
			}
		}
		if networks == 0 && r["publish.manual"]+r["publish.now"]+r["publish.automatic"] > 0 {
			return fmt.Errorf("%s: select a destination", t)
		}
	}
	seen := map[DraftIDs]bool{}
	for key, o := range p.Offers {
		pair := DraftIDs{Product: o.Product, Plan: o.Plan}
		if !pair.Valid(key) || !validNumber(o.Price) || !validNumber(o.AnnualMinor) {
			return errors.New("enter positive annual amounts and numeric IDs for a known plan or pack")
		}
		if seen[pair] || !currency.MatchString(o.Currency) {
			return errors.New("check duplicate product/plan or currency code")
		}
		seen[pair] = true
	}
	return nil
}

// Changes is generated from validated snapshots, never from a client summary.
func (p Policy) Changes(next Policy) []string {
	changes := []string{}
	for t, r := range p.Matrix {
		for key, v := range r {
			if n := next.Matrix[t][key]; v != n {
				changes = append(changes, fmt.Sprintf("%s · %s  %d → %d", t, key, v, n))
			}
		}
	}
	for k, v := range next.Offers {
		if !reflect.DeepEqual(p.Offers[k], v) {
			changes = append(changes, "Annual offer · "+k)
		}
	}
	for k := range p.Offers {
		if _, ok := next.Offers[k]; !ok {
			changes = append(changes, "Remove annual offer · "+k)
		}
	}
	slices.Sort(changes)
	return changes
}
