package packmedia

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/plans"
)

func TestDiscoveryAcrossRevisions(t *testing.T) {
	m, _, sign := fixture(t)
	// Simulate the original signed schema. No discovery field is required.
	m.Category, m.CategoryFr, m.Tags = "", "", nil
	for i := range m.Items {
		m.Items[i].Category, m.Items[i].CategoryFr, m.Items[i].Tags = "", "", nil
	}
	old := sign(m)
	restart := profile(t, plans.Rules{m.Rule: 1})
	initial := restart()
	if initial.packs[old] == nil || !initial.packs[old].valid() {
		t.Fatal("original release lost")
	}
	download := func(s *store, revision string) {
		ask(t, s, "/step", &action{Revision: revision, Items: []string{m.Items[0].ID}}, 200)
	}
	download(initial, old)
	m.Version++
	m.Category, m.CategoryFr = "Paper textures", "Textures de papier"
	m.Tags = []string{"backgrounds", "fonds"}
	m.Items[0].Category, m.Items[0].CategoryFr = "Landscape", "Paysage"
	m.Items[0].Tags = []string{"sunset", "crépuscule"}
	tagged := sign(m)
	current := restart()
	download(current, tagged)
	// Replacing a release must preserve each earlier inventory's own metadata.
	m.Version++
	m.Tags = []string{"prints"}
	m.Items[0].Tags = []string{"horizon"}
	newest := sign(m)
	s := restart()
	var got inventory
	must(t, json.Unmarshal(ask(t, s, "", nil, 200), &got))
	if got.Invalid || len(got.Packs) != 4 {
		t.Fatalf("unexpected inventory: invalid=%v count=%d", got.Invalid, len(got.Packs))
	}
	for _, p := range got.Packs {
		a := p.Items[0]
		switch p.Revision {
		case hash(paperIndex):
			if p.ID != "studio-paper" || p.Category != "Paper textures" || !slices.Contains(a.Tags, "sunset") {
				t.Fatal("local annotations changed the paper revision or disappeared")
			}
		case old:
			if !p.Archived || p.CanUse || p.Category != "" || len(a.Tags) != 0 || a.Received == 0 {
				t.Fatal("legacy storage metadata or rights changed")
			}
		case tagged:
			if !p.Archived || p.CanUse || p.CategoryFr != "Textures de papier" || !slices.Contains(p.Tags, "fonds") ||
				a.Category != "Landscape" || a.CategoryFr != "Paysage" || !slices.Contains(a.Tags, "crépuscule") {
				t.Fatal("tagged history missing or reused for access")
			}
		case newest:
			if p.Archived || !p.CanUse || !slices.Equal(p.Tags, []string{"prints"}) || !slices.Equal(a.Tags, []string{"horizon"}) {
				t.Fatal("current discovery data did not survive inventory serialization")
			}
		default:
			t.Fatalf("unexpected revision %s", p.Revision)
		}
	}
}

func TestRejectInvalidDiscovery(t *testing.T) {
	m, _, sign := fixture(t)
	bad := []func(*manifest){
		func(x *manifest) { x.Category = "  " },
		func(x *manifest) { x.CategoryFr = "line\nbreak" },
		func(x *manifest) { x.Category = strings.Repeat("a", 81) },
		func(x *manifest) { x.Tags = []string{"paper", "Paper"} },
		func(x *manifest) { x.Tags = []string{" "} },
		func(x *manifest) { x.Items[0].Category = "invalid\tcategory" },
		func(x *manifest) { x.Items[0].Tags = []string{strings.Repeat("x", 49)} },
		func(x *manifest) { x.Items[0].Tags = strings.Fields("a b c d e f g h i j k l m n o p q") },
	}
	for i, mutate := range bad {
		x := m
		x.Items = slices.Clone(m.Items)
		mutate(&x)
		sign(x)
		if available, invalid := optionalReleases(); !invalid || len(available) > 0 {
			t.Fatalf("invalid metadata visible, case %d", i)
		}
	}
}
