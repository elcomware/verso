package project

import (
	"encoding/json"
	"reflect"
	"testing"
)

func TestArtworkParts(t *testing.T) {
	doc := designFixture(t)
	part := ArtworkPart{X: -4, Y: 5, Scale: 120, Angle: -25, Opacity: 68, Mask: "circle"}
	parts := map[string]ArtworkPart{"6/2": part, "18/33": part}
	layer := Treatment{Anchor: "top-left", Role: "accent", Scale: 120, Parts: parts}
	doc.Pages[0].Style = 6
	doc.Pages[0].Artwork = &Artwork{Base: layer, Sizes: map[string]Treatment{"story": layer}}
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	wire, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err = json.Unmarshal(wire, &restored); err != nil || restored.Validate() != nil || !reflect.DeepEqual(restored, doc) {
		t.Fatal("artwork shape changed after round trip", err)
	}
	for _, name := range []string{"6/4", "7/32", "8/8", "9/3", "10/6", "11/5", "12/0", "13/4", "14/19", "15/4", "16/5", "17/7", "18/34", "19/0", "", "7/", "07/1", "7/01", "6/-1", "6/1/2"} {
		if part.valid(name) {
			t.Errorf("bad part ID %q", name)
		}
	}
	for _, mask := range []string{"none", "circle", "diamond", "arch"} {
		part.Mask = mask
		if !part.valid("7/31") {
			t.Errorf("mask %q rejected", mask)
		}
	}
	for _, change := range []func(*ArtworkPart){
		func(p *ArtworkPart) { p.X = 76 },
		func(p *ArtworkPart) { p.Y = -76 },
		func(p *ArtworkPart) { p.Angle = -181 },
		func(p *ArtworkPart) { p.Opacity = 101 },
		func(p *ArtworkPart) { p.Scale = 24 },
		func(p *ArtworkPart) { p.Scale = 201 },
		func(p *ArtworkPart) { p.Mask = "freehand" },
	} {
		invalid := part
		change(&invalid)
		parts["6/2"] = invalid
		if doc.Validate() == nil {
			t.Errorf("bad part accepted %+v", invalid)
		}
	}
}
