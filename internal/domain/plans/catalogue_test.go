package plans

import (
	"encoding/json"
	"testing"
)

func TestCatalogueAccess(t *testing.T) {
	p := Default()
	if err := p.Validate(); err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(p)
	if err != nil || len(raw)+4096 >= MaxPolicyBytes {
		t.Fatal("catalogue exceeds the policy endpoints' budget")
	}
	for i, tier := range tiers {
		r := p.Matrix[tier]
		for key, level := range map[string]int{"wizard": 1, "articles": 1, "books": 0, "sync.google": 1, "sync.projects": 0, "export.mp4": 2, "video.doodle": 3, "art.colour": 3, "art.illustrations": 3, "video.audio": 0, "publish.automatic": 0} {
			if have := r.Enabled(key); have != (i >= level) {
				t.Errorf("%s %s enabled=%v", tier, key, have)
			}
		}
	}
	u := p.Matrix[Ultimate]
	u["video"] = 0
	if u.Enabled("video.doodle") || u.Enabled("video.audio") || u.Enabled("export.mp4") {
		t.Fatal("module off did not lock its children")
	}
	u["video"] = 1
	u["video.doodle"] = 0
	if !u.Enabled("video.audio") || u.Enabled("video.doodle") || u.Enabled("no-such-key") {
		t.Fatal("individual decision affected siblings")
	}
}

func TestUpgradeAddsNewKeysButNeverChangesExplicitDecisions(t *testing.T) {
	p := Default()
	for _, r := range p.Matrix {
		delete(r, "art.colour")
		delete(r, "sync.google")
		r["network.instagram"] = 0
		r["publish.automatic"] = 0
		r["pack.The ritual"] = 0
	}
	if p.Validate() == nil {
		t.Fatal("owner draft missing decisions")
	}
	for tier, r := range p.Matrix {
		r.Upgrade(tier)
		if r.Enabled("art.colour") != (tier == Ultimate) || r.Enabled("sync.google") != (tier != Free) || r.Enabled("network.instagram") || r.Enabled("publish.automatic") || r.Enabled("pack.The ritual") {
			t.Fatal("inconsistent upgrade for", tier)
		}
	}
	if err := p.Validate(); err != nil {
		t.Fatal(err)
	}
	if !(Build{"articles": {Free}}).Apply(Free, nil).Enabled("articles") || (Build{"articles": {Free}}).Apply(Free, p.Matrix[Free]).Enabled("articles") {
		t.Fatal("build expanded owner's authority")
	}
}

func TestIndependentVideoSceneQuotas(t *testing.T) {
	p := Default()
	for tier, want := range map[Tier]int{Free: 5, Mini: 20, Max: 20, Ultimate: 150} {
		row := p.Matrix[tier]
		if row["video.scenes"] != want || row["pages"] > 20 || row["export.pages"] > 20 {
			t.Fatal(tier, row["video.scenes"])
		}
		delete(row, "video.scenes")
		row.Upgrade(tier)
		if row["video.scenes"] != want {
			t.Fatal("failed legacy quota upgrade", tier)
		}
		row["video.scenes"] = 13
		row.Upgrade(tier)
		if row["video.scenes"] != 13 {
			t.Fatal("overwrote published quota", tier)
		}
	}
	if err := p.Validate(); err != nil {
		t.Fatal(err)
	}
	p.Matrix[Max]["video.scenes"] = 151
	if p.Validate() == nil {
		t.Fatal("accepted 151 scenes")
	}
}
