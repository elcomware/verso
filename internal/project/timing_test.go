package project

import (
	"encoding/json"
	"testing"
)

func TestPortableVideoCuts(t *testing.T) {
	p := designFixture(t)
	p.Pages[0].Duration = 2.6
	gain := 0.7
	v := &Timing{
		Crop: &ClipCrop{X: 0.25, Y: 0.75, Zoom: 2}, ClipGain: &gain,
		Dissolve: 0.3, Overlay: &OverlayWindow{Start: 0.3, End: 2},
		Effect: "None", Phase: "In", Ease: "Linear", Speed: 1.5, Start: 1, Seconds: .8, Scale: 110,
		Source: &VideoSource{Asset: "clip1", Seconds: 6},
		Keys:   []ScaleKey{{Time: .2, Scale: 115}, {Time: 1.1, Scale: 120}},
	}
	p.Pages[0].Timing = v
	if err := p.Validate(); err != nil {
		t.Fatal(err)
	}
	b, err := json.Marshal(p)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err := json.Unmarshal(b, &restored); err != nil || restored.Validate() != nil || restored.Pages[0].Timing.Speed != 1.5 {
		t.Fatal("video timing was not preserved")
	}
	cut := restored.Pages[0].Timing
	if cut.ClipGain == nil || *cut.ClipGain != gain || cut.Crop == nil || *cut.Crop != *v.Crop || cut.Overlay == nil || *cut.Overlay != *v.Overlay || cut.Dissolve != v.Dissolve {
		t.Fatal("audio, transition, overlay or crop lost in transit")
	}
	for _, mutate := range []func(*Timing){
		func(c *Timing) { c.Start = 3 },
		func(c *Timing) { n := 1.1; c.ClipGain = &n },
		func(c *Timing) { c.Dissolve = 2 },
		func(c *Timing) { c.Crop = &ClipCrop{X: -1, Zoom: 1} },
		func(c *Timing) { c.Overlay = &OverlayWindow{Start: 2, End: 0.2} },
		func(c *Timing) { c.Overlay = &OverlayWindow{End: 2.7} },
		func(c *Timing) { c.Source = &VideoSource{Asset: "file:local", Seconds: 12} },
		func(c *Timing) { c.Speed = 0 },
		func(c *Timing) { c.Keys = []ScaleKey{{Time: 1, Scale: 110}, {Time: 1, Scale: 115}} },
		func(c *Timing) { c.Effect = "unsupported" },
		func(c *Timing) { c.Source = nil },
	} {
		copy := *v
		mutate(&copy)
		p.Pages[0].Timing = &copy
		if p.Validate() == nil {
			t.Fatalf("invalid timing accepted: %#v", copy)
		}
	}
}
