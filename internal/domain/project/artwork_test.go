package project

import (
	"encoding/json"
	"reflect"
	"testing"
)

func TestAdjustableArtworkRoundTrip(t *testing.T) {
	doc := designFixture(t)
	base := Treatment{Material: "paper", Depth: 43, Anchor: "bottom-right", Role: "accent", Seed: 73, Skew: -8, Intensity: 72, Mask: 80, Overlay: 32, Scale: 92}
	other := Treatment{Material: "linen", Depth: 0, Anchor: "top-left", Role: "paper", Seed: 0, Intensity: 0, Mask: 0, Overlay: 0, Scale: 50}
	doc.Pages[0].Style = 18
	doc.Pages[0].Artwork = &Artwork{Base: base, Sizes: map[string]Treatment{"story": other}}
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	encoded, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var copy Project
	if err = json.Unmarshal(encoded, &copy); err != nil || copy.Validate() != nil || !reflect.DeepEqual(copy, doc) {
		t.Fatal("changed saved pattern", err)
	}
	a := doc.Pages[0].Artwork
	for name, breakRule := range map[string]func(*Treatment){
		"material":  func(x *Treatment) { x.Material = "stock" },
		"depth":     func(x *Treatment) { x.Depth = 101 },
		"negative":  func(x *Treatment) { x.Depth = -1 },
		"skew":      func(x *Treatment) { x.Skew = 25 },
		"seed":      func(x *Treatment) { x.Seed = 10000 },
		"anchor":    func(x *Treatment) { x.Anchor = "auto" },
		"role":      func(x *Treatment) { x.Role = "custom" },
		"intensity": func(x *Treatment) { x.Intensity = -1 },
		"mask":      func(x *Treatment) { x.Mask = 101 },
		"scale":     func(x *Treatment) { x.Scale = 170 },
		"overlay":   func(x *Treatment) { x.Overlay = 101 },
	} {
		invalid := base
		breakRule(&invalid)
		a.Base = invalid
		if doc.Validate() == nil {
			t.Fatal("accepted invalid", name)
		}
		a.Base = base
		a.Sizes["story"] = invalid
		if doc.Validate() == nil {
			t.Fatal("accepted invalid override", name)
		}
		a.Sizes["story"] = other
	}
	a.Sizes["unknown"] = base
	if doc.Validate() == nil {
		t.Fatal("unknown size accepted")
	}
	delete(a.Sizes, "unknown")
	doc.Pages[0].Style = 5
	doc.Pages[0].Layers = nil
	doc.Schema = 1
	if doc.Validate() == nil {
		t.Fatal("legacy schema accepted custom artwork")
	}
}
