package plans

import (
	_ "embed"
	"encoding/json"
	"maps"
	"slices"
	"strings"

	"github.com/elcomware/verso/internal/domain/video"
)

// The editor and account service consume the same shipped catalogue. The
// catalogue seeds defaults, never identity, role or purchase information.
//
//go:embed catalogue.json
var catalogue []byte

// A policy contains all four columns. Bound writes at both HTTP hops and
// allow status replies enough headroom for account and offer metadata.
const MaxPolicyBytes = 2 << 20

type capability struct {
	Key     string `json:"key"`
	Minimum string `json:"minimum"`
	Parent  string `json:"parent"`
}

var registered, defaults, packDefaults = registry()

func registry() (map[string]capability, Matrix, map[string]Tier) {
	var entries []capability
	if err := json.Unmarshal(catalogue, &entries); err != nil {
		panic(err)
	}
	byKey := make(map[string]capability, len(entries))
	packs := map[string]Tier{}
	m := Matrix{}
	for _, tier := range tiers {
		m[tier] = Rules{"projects": 100000, "queue": 10000, "pages": 20, "export.pages": 20}
	}
	m[Free]["pages"], m[Free]["export.pages"] = 5, 5
	for _, tier := range tiers {
		m[tier]["video.scenes"] = m[tier]["pages"]
	}
	m[Ultimate]["video.scenes"] = video.MaxScenes
	for _, entry := range entries {
		minimum := Tier(strings.ToLower(entry.Minimum))
		idx := slices.Index(tiers, minimum)
		if idx < 0 || entry.Key == "" || limits[entry.Key] > 0 || byKey[entry.Key].Key != "" || strings.HasPrefix(entry.Key, "download:") {
			panic("invalid plan catalogue entry " + entry.Key)
		}
		byKey[entry.Key] = entry
		if name, ok := strings.CutPrefix(entry.Key, "pack."); ok {
			packs[name] = minimum
		}
		for i, tier := range tiers {
			n := 0
			if i >= idx {
				n = 1
			}
			m[tier][entry.Key] = n
		}
	}
	for key := range byKey {
		seen := map[string]bool{}
		for k := key; k != ""; k = byKey[k].Parent {
			if seen[k] || byKey[k].Key == "" {
				panic("invalid plan catalogue parent for " + key)
			}
			seen[k] = true
		}
	}
	return byKey, m, packs
}

func Default() Policy {
	p := Policy{Matrix: Matrix{}, Offers: map[string]Offer{}}
	for tier, row := range defaults {
		p.Matrix[tier] = maps.Clone(row)
	}
	return p
}

// Upgrade only immutable, previously published decisions, never an owner
// draft. Keep explicit denials as well as non-monotonic opt-ins intact.
func (r Rules) Upgrade(t Tier) {
	if r == nil {
		return
	}
	r.ExpandLegacyPacks()
	if _, exists := r["video.scenes"]; !exists {
		if t.Public() == Ultimate {
			r["video.scenes"] = video.MaxScenes
		} else {
			r["video.scenes"] = r["pages"]
		}
	}
	for key := range registered {
		if _, exists := r[key]; !exists {
			r[key] = defaults[t.Public()][key]
		}
	}
}

// Enabled requires both the individual switch and every enclosing group.
// A missing or unrecognised key cannot be used as a positive decision.
func (r Rules) Enabled(key string) bool {
	if key == "" {
		return false
	}
	for key != "" {
		entry, ok := registered[key]
		if !ok || r[key] != 1 {
			return false
		}
		key = entry.Parent
	}
	return true
}
