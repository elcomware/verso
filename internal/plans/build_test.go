package plans

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
	"testing/fstest"
)

func TestReadBuild(t *testing.T) {
	parse := func(raw string) (Build, error) {
		return ReadBuild(fstest.MapFS{"plan-access.json": &fstest.MapFile{Data: []byte(raw)}})
	}
	if b, err := ReadBuild(fstest.MapFS{}); err != nil || len(b) != 0 {
		t.Fatal(b, err)
	}
	b, err := parse(`{"agent":["max","ultimate"],"books":[]}`)
	if err != nil || !b.Restricts("books") || !b.Allows(LegacyPro, "agent") || b.Allows(Mini, "agent") || b.Allows(Ultimate, "books") {
		t.Fatal(b, err)
	}
	for _, bad := range []string{`null`, `[]`, `{"agent":null}`, `{"agent":false}`, `{"agent":[],"agent":["free"]}`, `{"agent":["free","free"]}`,
		`{"agent":["unknown"]}`, `{"agent":["pro"]}`, `{"agent":["Mini"]}`, `{"pack.Unknown":[]}`, `{"pack.Studio collection":["max"]}`,
		`{"publish.automatic":["free"]}`, `{"export.png":[]}`, `{} {}`} {
		if _, err := parse(bad); err == nil {
			t.Fatal("accepted", bad)
		}
	}
}

func TestBuildSchemaMatchesEditor(t *testing.T) {
	raw, err := os.ReadFile("../../features.json")
	if err != nil {
		t.Fatal(err)
	}
	var input struct {
		PlanAccess map[string]json.RawMessage `json:"planAccess"`
	}
	if err = json.Unmarshal(raw, &input); err != nil {
		t.Fatal(err)
	}
	if len(input.PlanAccess) != len(industry)+len(scopes)+len(switches) {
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
