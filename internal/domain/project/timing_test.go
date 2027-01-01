package project

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestPortableVideoCuts(t *testing.T) {
	p := designFixture(t)
	p.Pages[0].Duration = 2.6
	gain := 0.7
	v := &Timing{
		Crop: &ClipCrop{X: 0.25, Y: 0.75, Zoom: 2, Rotation: -45, Fit: "contain"}, ClipGain: &gain,
		Dissolve: 0.3, Overlay: &OverlayWindow{Start: 0.3, End: 2},
		Effect: "None", Phase: "In", Ease: "Linear", Speed: 1.5, Start: 1, Seconds: .8, Scale: 110,
		Source: &VideoSource{Asset: "clip1", Seconds: 6, Name: "Workshop.mp4", SHA256: strings.Repeat("a", 64)},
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
	if cut.ClipGain == nil || *cut.ClipGain != gain || cut.Crop == nil || *cut.Crop != *v.Crop || cut.Overlay == nil || *cut.Overlay != *v.Overlay || cut.Dissolve != v.Dissolve || cut.Source == nil || *cut.Source != *v.Source {
		t.Fatal("audio, transition, overlay or crop lost in transit")
	}
	for _, mutate := range []func(*Timing){
		func(c *Timing) { c.Start = 3 },
		func(c *Timing) { n := 1.1; c.ClipGain = &n },
		func(c *Timing) { c.Dissolve = 2 },
		func(c *Timing) { c.Crop = &ClipCrop{X: -1, Zoom: 1} },
		func(c *Timing) { c.Crop = &ClipCrop{X: .5, Y: .5, Zoom: 1, Rotation: 181} },
		func(c *Timing) { c.Crop = &ClipCrop{X: .5, Y: .5, Zoom: 1, Fit: "stretch"} },
		func(c *Timing) { c.Overlay = &OverlayWindow{Start: 2, End: 0.2} },
		func(c *Timing) { c.Overlay = &OverlayWindow{End: 2.7} },
		func(c *Timing) { c.Source = &VideoSource{Asset: "file:local", Seconds: 12} },
		func(c *Timing) { c.Source = &VideoSource{Asset: "clip1", Seconds: 6, Name: "/local/file.mp4"} },
		func(c *Timing) { c.Source = &VideoSource{Asset: "clip1", Seconds: 6, SHA256: "wrong"} },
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

func TestSharedVideoSourceIdentity(t *testing.T) {
	p := designFixture(t)
	base := &Timing{Effect: "None", Phase: "In", Ease: "Linear", Seconds: 1, Scale: 100, Speed: 1, Keys: []ScaleKey{}, Source: &VideoSource{Asset: "clip", Seconds: 6, Name: "clip.webm", SHA256: strings.Repeat("a", 64)}}
	p.Pages[0].Timing = base
	p.Pages = append(p.Pages, p.Pages[0])
	p.Pages[1].ID = "second"
	conflict := *base
	conflict.Source = &VideoSource{Asset: "clip", Seconds: 6, SHA256: strings.Repeat("b", 64)}
	p.Pages[1].Timing = &conflict
	if p.Validate() == nil {
		t.Fatal("conflicting checksums accepted")
	}
	conflict.Source.SHA256 = ""
	if err := p.Validate(); err != nil {
		t.Fatal("legacy cut rejected", err)
	}
	for _, raw := range []string{`{"asset":"clip","seconds":6,"sha256":null}`, `{"asset":"clip","seconds":6,"name":null}`, `{"asset":"clip","seconds":6,"name":"file://local"}`, `{"asset":"clip","seconds":6,"handle":"device"}`} {
		var source VideoSource
		if json.Unmarshal([]byte(raw), &source) == nil {
			t.Fatal("invalid source accepted", raw)
		}
	}
}
func TestSceneRatesAndLayerWindows(t *testing.T) {
	p := designFixture(t)
	rate := 24
	lo, hi := 0.25, 0.75
	p.Pages[0].Layers[1].Window = &LayerWindow{Start: &lo, End: &hi}
	p.Pages[0].Timing = &Timing{FPS: &rate, Effect: "Fade", Phase: "In", Ease: "Ease out", Seconds: .4, Dissolve: .3, Scale: 100, Speed: 1, Keys: []ScaleKey{}}
	p.Pages = append(p.Pages, p.Pages[0])
	p.Pages[1].ID = "end"
	p.Pages[1].Timing = nil
	for _, n := range []int{24, 25, 30, 50, 60} {
		rate = n
		raw, err := json.Marshal(p)
		var out Project
		if err != nil || json.Unmarshal(raw, &out) != nil || out.Validate() != nil {
			t.Fatalf("invalid scene for %d fps", n)
		}
		first := out.Pages[0]
		w := first.Layers[1].Window
		if first.ID != "intro" || out.Pages[1].ID != "end" || first.Timing.FPS == nil || *first.Timing.FPS != n || first.Timing.Dissolve != .3 || first.Timing.Ease != "Ease out" || w == nil || *w.Start != lo || *w.End != hi {
			t.Fatal("scene settings changed during round trip")
		}
	}
	for _, n := range []int{-1, 0, 23, 100} {
		rate = n
		if p.Validate() == nil {
			t.Fatalf("accepted %d fps", n)
		}
	}
	rate = 30
	outside := 1.01
	for _, window := range []*LayerWindow{{}, {Start: &lo}, {End: &hi}, {Start: &hi, End: &lo}, {Start: &lo, End: &outside}} {
		p.Pages[0].Layers[1].Window = window
		if p.Validate() == nil {
			t.Fatal("accepted bad layer interval")
		}
	}
}

func TestPortableBrandMotion(t *testing.T) {
	p := designFixture(t)
	for _, effect := range []string{"Still", "Title fade", "Line reveal", "Slide", "Focus shift", "None", "Fade", "Rise", "Zoom"} {
		p.Pages[0].Timing = &Timing{Effect: effect, Phase: "In", Ease: "Ease out", Seconds: .5, Scale: 100, Speed: 1, Keys: []ScaleKey{{Time: .2, Scale: 120}}}
		if err := p.Validate(); err != nil {
			t.Fatalf("%s: %v", effect, err)
		}
		b, err := json.Marshal(p)
		if err != nil {
			t.Fatal(err)
		}
		var restored Project
		if err := json.Unmarshal(b, &restored); err != nil || restored.Validate() != nil || restored.Pages[0].Timing.Effect != effect || restored.Pages[0].Timing.Keys[0].Scale != 120 {
			t.Fatalf("changed effect or scale keys in %s", effect)
		}
	}
}

func TestClipCropPortableOptionalFields(t *testing.T) {
	for _, raw := range []string{
		`{"x":0.5,"y":0.5,"zoom":1,"fit":null}`,
		`{"x":0.5,"y":0.5,"zoom":1,"rotation":null}`,
		`{"x":0.5,"y":0.5,"zoom":1,"fit":""}`,
		`{"x":0.5,"y":0.5,"zoom":1,"fit":"stretch"}`,
		`{"x":0.5,"y":0.5,"zoom":1,"unknown":2}`,
		`{"x":0.5,"zoom":1}`,
	} {
		var crop ClipCrop
		if json.Unmarshal([]byte(raw), &crop) == nil {
			t.Fatalf("invalid crop accepted %s", raw)
		}
	}
	legacy := `{"x":0.5,"y":0.5,"zoom":1}`
	var crop ClipCrop
	if err := json.Unmarshal([]byte(legacy), &crop); err != nil {
		t.Fatal(err)
	}
	back, err := json.Marshal(crop)
	if err != nil || string(back) != legacy {
		t.Fatalf("legacy serialization changed: %s %v", back, err)
	}
}
