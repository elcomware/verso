package plans

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

func TestParseBuild(t *testing.T) {
	b, err := ParseBuild([]byte(`{"agent":["max","ultimate"],"books":[]}`))
	if err != nil || !b.Restricts("books") || !b.Allows(LegacyPro, "agent") || b.Allows(Mini, "agent") || b.Allows(Ultimate, "books") {
		t.Fatal(b, err)
	}
	for _, bad := range []string{"", `null`, `[]`, `{"agent":null}`, `{"agent":false}`, `{"agent":[],"agent":["free"]}`, `{"agent":["free","free"]}`,
		`{"agent":["unknown"]}`, `{"agent":["pro"]}`, `{"agent":["Mini"]}`, `{"pack.Unknown":[]}`, `{"pack.Studio collection":["max"]}`,
		`{"publish.automatic":["free"]}`, `{"export.png":[]}`, `{} {}`} {
		if _, err := ParseBuild([]byte(bad)); err == nil {
			t.Fatal("accepted", bad)
		}
	}
}

func TestBuildSchemaMatchesEditor(t *testing.T) {
	raw, err := os.ReadFile("../../../features.json")
	if err != nil {
		t.Fatal(err)
	}
	var input struct {
		PlanAccess map[string]json.RawMessage `json:"planAccess"`
	}
	if err = json.Unmarshal(raw, &input); err != nil {
		t.Fatal(err)
	}
	if len(input.PlanAccess) != len(packDefaults)+len(scopes)+len(switches) {
		t.Fatal("incomplete planAccess")
	}
	for k := range input.PlanAccess {
		if !knownKey(k) {
			t.Fatal(k)
		}
	}
}

func TestLocalBuildAndHostedCeiling(t *testing.T) {
	const key = "pack.Business briefing"
	b := Build{"agent": {Max, Ultimate}, key: {Free, Max}, "pack.Sunday fellowship": {}, "tool.graphics": {Mini}}
	for _, tier := range tiers {
		r := b.Apply(tier, nil)
		if (r[key] == 1) != (tier == Free || tier == Max) || (r["tool.graphics"] == 1) != (tier == Mini) || (r["agent"] == 1) != (tier == Max || tier == Ultimate) || r["pack.Sunday fellowship"] != 0 || r["pack.Summit series"] != 1 {
			t.Fatal(tier, r)
		}
	}
	if b.Apply("typo", nil) != nil {
		t.Fatal("unknown tier")
	}
	owner := Default().Matrix[Free]
	owner[key] = 0
	if b.Apply(Free, owner)[key] != 0 {
		t.Fatal("release must not grant hosted pack")
	}
	signed := PackRelease{ID: "briefing", Version: 3, Revision: strings.Repeat("a", 64)}.GrantKey(key)
	owner[key], owner[signed] = 1, 1
	for _, tier := range tiers {
		r := b.Apply(tier, owner)
		if r[key] != r[signed] || (r[key] == 1) != (tier == Free || tier == Max) {
			t.Fatal(tier, r)
		}
	}
	if owner[signed] != 1 || owner[key] != 1 {
		t.Fatal("mutated account snapshot")
	}
	if (Build{"packs": {Max}}).Apply(Free, owner)[signed] != 0 {
		t.Fatal("pack module denied")
	}
}

func TestHistoricalPacksAreIndependentAfterUpgrade(t *testing.T) {
	p := Default()
	for _, r := range p.Matrix {
		delete(r, "pack.Sunday fellowship")
		delete(r, "pack.Business briefing")
	}
	if p.Validate() == nil {
		t.Fatal("new drafts must include both switches")
	}
	p.Matrix[Free]["pack.Summit series"] = 0
	p.Matrix[Mini]["pack.Product pulse"] = 0
	for _, r := range p.Matrix {
		r.ExpandLegacyPacks()
	}
	if err := p.Validate(); err != nil {
		t.Fatal(err)
	}
	if p.Matrix[Free]["pack.Sunday fellowship"] != 0 || p.Matrix[Mini]["pack.Business briefing"] != 0 {
		t.Fatal("legacy owner decisions lost")
	}
	p.Matrix[Mini]["pack.Business briefing"] = 1
	p.Matrix[Mini].ExpandLegacyPacks()
	if p.Matrix[Mini]["pack.Business briefing"] != 1 || p.Matrix[Mini]["pack.Product pulse"] != 0 {
		t.Fatal("independence lost")
	}
}

func TestKnownPackUsesOnlyExactDisplayNames(t *testing.T) {
	for _, name := range []string{"Violet Grid", "Coral Noir", "Process Studio", "Studio collection", "The ritual"} {
		if !KnownPack(name) || KnownPack("pack."+name) || KnownPack(strings.ToLower(name)) {
			t.Fatal("expected exact, unprefixed pack name", name)
		}
	}
	for _, invalid := range []string{"", "mini", "pack.", "Unknown", "Coral Noir "} {
		if KnownPack(invalid) {
			t.Fatal("accepted", invalid)
		}
	}
}

func TestComponentPackDefaultsAndReleaseCeilings(t *testing.T) {
	p := Default()
	if len(p.Offers) != 0 {
		t.Fatal("adding a component pack must not publish a listing")
	}
	for key, allow := range map[string][4]int{
		"pack.Violet Grid":    {1, 1, 1, 1},
		"pack.Coral Noir":     {1, 1, 1, 1},
		"pack.Process Studio": {1, 1, 1, 1},
	} {
		for i, tier := range tiers {
			if p.Matrix[tier][key] != allow[i] || Build(nil).Apply(tier, nil)[key] != allow[i] {
				t.Fatalf("unexpected standalone/host default: %s %s", key, tier)
			}
		}
		// An optional annual listing still needs distinct, valid operator IDs.
		if !(DraftIDs{Product: 1, Plan: 2}).Valid(key) {
			t.Fatal("owner cannot map", key)
		}
		b, err := ParseBuild([]byte(`{"` + key + `":["free","max"]}`))
		p.Matrix[Free][key] = 0
		if err != nil || b.Apply(Free, p.Matrix[Free])[key] != 0 {
			t.Fatal("build expanded hosted rights", key, err)
		}
		release := PackRelease{ID: "components", Version: 1, Revision: strings.Repeat("a", 64)}
		grant := release.GrantKey(key)
		owner := Rules{key: 1, grant: 1}
		if b.Apply(Free, owner)[grant] != 1 || b.Apply(Ultimate, owner)[grant] != 0 ||
			(Build{"packs": {Max}}).Apply(Free, owner)[grant] != 0 {
			t.Fatal("approved grant must still respect build switches", key)
		}
	}
}
