package plans

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"maps"
	"slices"
	"strings"
)

// Build contains only explicit allow lists. Unlisted decisions are delegated
// to the verified owner policy (or the standalone defaults).
type Build map[string][]Tier

var scopes = []string{"agent", "articles", "books", "video", "ai", "packs"}
var switches = strings.Fields("tool.graphics tool.templates assets.online collection.editorial control.background control.size video.captions video.audio export.jpg export.webp export.zip export.pdf export.mp4")

func knownKey(k string) bool {
	if name, ok := strings.CutPrefix(k, "pack."); ok {
		return KnownPack(name)
	}
	return slices.Contains(scopes, k) || slices.Contains(switches, k)
}

// ParseBuild validates a single release access map. Duplicate keys, unknown
// switches and invalid plan names must never be interpreted as defaults.
func ParseBuild(data []byte) (Build, error) {
	invalid := errors.New("invalid Verso plan-access.json")
	d := json.NewDecoder(bytes.NewReader(data))
	if tok, err := d.Token(); err != nil || tok != json.Delim('{') {
		return nil, invalid
	}
	b := Build{}
	for d.More() {
		tok, err := d.Token()
		k, ok := tok.(string)
		if err != nil || !ok || !knownKey(k) || b[k] != nil {
			return nil, invalid
		}
		var list []Tier
		if err := d.Decode(&list); err != nil || list == nil {
			return nil, invalid
		}
		for i, t := range list {
			if !slices.Contains(tiers, t) || slices.Contains(list[:i], t) {
				return nil, invalid
			}
		}
		if k == "pack.Studio collection" && !slices.Contains(list, Free) {
			return nil, invalid
		}
		b[k] = list
	}
	if tok, err := d.Token(); err != nil || tok != json.Delim('}') || d.Decode(new(any)) != io.EOF {
		return nil, invalid
	}
	return b, nil
}

// Allows reports only the release ceiling. A listing still requires a
// verified account, and a download requires the matching release grant.
func (b Build) Allows(t Tier, key string) bool {
	list, ok := b[key]
	return !ok || slices.Contains(list, t.Public())
}

// Restricts allows unrestricted editor saves to stay local, even offline.
func (b Build) Restricts(keys ...string) bool {
	for _, k := range keys {
		if v, ok := b[k]; ok && len(v) < len(tiers) {
			return true
		}
	}
	return false
}

// ExpandLegacyPacks migrates older account rows without granting new packs.
// Draft validation still requires independent switches on every new plan.
func (r Rules) ExpandLegacyPacks() {
	_, a := r["pack.Sunday fellowship"]
	_, b := r["pack.Business briefing"]
	if r != nil && !a && !b {
		r["pack.Sunday fellowship"] = r["pack.Summit series"]
		r["pack.Business briefing"] = r["pack.Product pulse"]
	}
	// The component packs launched together and have no parent purchase.
	// Existing accounts keep their own policy until the owner opts in.
	_, violet := r["pack."+violetGrid]
	_, coral := r["pack."+coralNoir]
	_, process := r["pack."+processStudio]
	if r != nil && !violet && !coral && !process {
		r["pack."+violetGrid] = 0
		r["pack."+coralNoir] = 0
		r["pack."+processStudio] = 0
	}
}

// Apply intersects an authenticated row with the release. Only standalone
// installations pass nil. Failed account lookups must return no rules.
func (b Build) Apply(t Tier, account Rules) Rules {
	t = t.Public()
	if !slices.Contains(tiers, t) {
		return nil
	}
	r := maps.Clone(account)
	if account == nil {
		r = maps.Clone(defaults[t])
	} else {
		// The remote account is authoritative. Do not turn missing server
		// decisions into grants. Older authorities omitted these six module
		// switches, which were previously controlled only by release builds.
		r.ExpandLegacyPacks()
		for _, key := range scopes {
			if _, found := r[key]; !found {
				r[key] = defaults[t][key]
			}
		}
	}
	for k, list := range b {
		if !slices.Contains(list, t) {
			r[k] = 0
		} else if account == nil {
			r[k] = 1
		}
	}
	for k := range r {
		if strings.HasPrefix(k, "pack.") && r["packs"] != 1 {
			r[k] = 0
		}
		if key, ok := strings.CutPrefix(k, "download:"); ok {
			pack, _, _ := strings.Cut(key, ":")
			if r["packs"] != 1 || r[pack] != 1 {
				delete(r, k)
			}
		}
	}
	return r
}
