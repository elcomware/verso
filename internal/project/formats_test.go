package project

import "testing"

func TestCustomDimensionsAndPresetRevision(t *testing.T) {
	p := designFixture(t)
	v := 1
	p.PresetVersion = &v
	base := Treatment{Anchor: "top-left", Role: "ink", Scale: 100}
	for _, format := range []string{"custom-128x512", "custom-4096x1024", "custom-977x881", "custom-4096x4096", "story"} {
		p.Format = format
		p.Pages[0].Artwork = &Artwork{Base: base, Sizes: map[string]Treatment{format: base}}
		if p.Validate() != nil {
			t.Errorf("rejected %q", format)
		}
	}
	for _, bad := range []string{"custom-128x513", "custom-4097x1024", "custom-127x128", "custom-0128x128", "custom-128.0x128", "custom-128x128\n", "custom-999999x999999", "128x128"} {
		p.Format = bad
		if p.Validate() == nil {
			t.Errorf("accepted %q", bad)
		}
		p.Format = "square"
		p.Pages[0].Artwork.Sizes = map[string]Treatment{bad: base}
		if p.Validate() == nil {
			t.Errorf("accepted artwork size %q", bad)
		}
		p.Pages[0].Artwork.Sizes = nil
	}
	v = 2
	if p.Validate() == nil {
		t.Fatal("accepted unknown preset revision")
	}
}
