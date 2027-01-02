package project

import (
	"encoding/json"
	"math"
	"strings"
	"testing"
)

func TestCaptionTrack(t *testing.T) {
	p := designFixture(t)
	p.VideoProject = true
	p.Captions = &Captions{Burn: true, Cues: []Cue{{0, 1550, "Lomé"}, {1550, 2210, "À bientôt"}}}
	if p.Validate() != nil {
		t.Fatal("valid captions rejected")
	}
	b, err := json.Marshal(p)
	if err != nil {
		t.Fatal(err)
	}
	var saved Project
	if json.Unmarshal(b, &saved) != nil || !saved.VideoProject || saved.Captions == nil || !saved.Captions.Burn || len(saved.Captions.Cues) != 2 || saved.Captions.Cues[1] != p.Captions.Cues[1] {
		t.Fatal("caption round trip failed")
	}
	for _, cue := range []Cue{{1000, 1800, "overlap"}, {1600, 1500, "reverse"}, {2000, 1200001, "long"}, {1700, 1800, " "}, {1700, 1800, "line\n\nnext"}, {1700, 1800, strings.Repeat("a", 241)}} {
		p.Captions.Cues[1] = cue
		if p.Validate() == nil {
			t.Fatal("invalid cue", cue)
		}
	}
}

func TestCaptionStyle(t *testing.T) {
	p := designFixture(t)
	p.VideoProject = true
	style := CaptionStyle{Font: "DM Sans", Weight: 500, Size: 46, Colour: "#e1ff23", Background: "#181817", Opacity: 80, Position: "top", Inset: 8}
	p.Captions = &Captions{Burn: true, Cues: []Cue{{0, 1550, "Lomé"}}, Style: &style}
	if p.Validate() != nil {
		t.Fatal("valid caption style rejected")
	}
	b, err := json.Marshal(p)
	if err != nil {
		t.Fatal(err)
	}
	var saved Project
	if json.Unmarshal(b, &saved) != nil || saved.Captions.Style == nil || *saved.Captions.Style != style {
		t.Fatal("caption style round trip failed")
	}
	for _, edit := range []func(*CaptionStyle){
		func(s *CaptionStyle) { s.Font = "Missing" },
		func(s *CaptionStyle) { s.Weight = 999 },
		func(s *CaptionStyle) { s.Size = 17 },
		func(s *CaptionStyle) { s.Size = 97 },
		func(s *CaptionStyle) { s.Opacity = 101 },
		func(s *CaptionStyle) { s.Colour = "red" },
		func(s *CaptionStyle) { s.Position = "left" },
		func(s *CaptionStyle) { s.Background = "#abc" },
		func(s *CaptionStyle) { s.Inset = -1 },
	} {
		bad := style
		edit(&bad)
		p.Captions.Style = &bad
		if p.Validate() == nil {
			t.Fatal("invalid caption style accepted", bad)
		}
	}
}

func TestMasterGain(t *testing.T) {
	p := designFixture(t)
	p.VideoProject = true
	legacy, err := json.Marshal(p)
	if err != nil || strings.Contains(string(legacy), `"masterGain"`) {
		t.Fatal("legacy master must remain omitted")
	}
	for _, value := range []float64{0, .5, 1} {
		p.MasterGain = &value
		if p.Validate() != nil {
			t.Fatalf("valid gain %v rejected", value)
		}
		data, err := json.Marshal(p)
		var saved Project
		if err != nil || json.Unmarshal(data, &saved) != nil || saved.MasterGain == nil || *saved.MasterGain != value || saved.Validate() != nil {
			t.Fatalf("gain %v failed round trip", value)
		}
	}
	for _, value := range []float64{-1, 2, math.NaN(), math.Inf(1)} {
		p.MasterGain = &value
		if p.Validate() == nil {
			t.Fatalf("invalid gain %v accepted", value)
		}
	}
	value := .5
	p.VideoProject = false
	p.MasterGain = &value
	if p.Validate() == nil {
		t.Fatal("nonvideo master accepted")
	}
}

func TestMusicDucking(t *testing.T) {
	p := designFixture(t)
	p.VideoProject = true
	legacy, err := json.Marshal(p)
	if err != nil || strings.Contains(string(legacy), `"musicDuckDb"`) {
		t.Fatal("legacy music ducking must remain omitted")
	}
	for _, value := range []float64{0, 12, 24} {
		p.MusicDuckDb = &value
		data, err := json.Marshal(p)
		var saved Project
		if err != nil || json.Unmarshal(data, &saved) != nil || saved.MusicDuckDb == nil || *saved.MusicDuckDb != value || saved.Validate() != nil {
			t.Fatalf("duck reduction %v failed round trip", value)
		}
	}
	for _, value := range []float64{-1, 25, math.NaN(), math.Inf(1)} {
		p.MusicDuckDb = &value
		if p.Validate() == nil {
			t.Fatalf("invalid music reduction %v accepted", value)
		}
	}
	value := 12.0
	p.VideoProject = false
	p.MusicDuckDb = &value
	if p.Validate() == nil {
		t.Fatal("nonvideo ducking accepted")
	}
}

func TestMasterLimiter(t *testing.T) {
	p := designFixture(t)
	p.VideoProject = true
	legacy, err := json.Marshal(p)
	if err != nil || strings.Contains(string(legacy), `"masterLimiter"`) {
		t.Fatal("legacy limiter must remain omitted")
	}
	for _, enabled := range []bool{true, false} {
		p.MasterLimiter = &enabled
		raw, err := json.Marshal(p)
		var reopened Project
		if err != nil || json.Unmarshal(raw, &reopened) != nil || reopened.MasterLimiter == nil || *reopened.MasterLimiter != enabled || reopened.Validate() != nil {
			t.Fatal("limiter round trip failed")
		}
	}
	p.VideoProject = false
	if p.Validate() == nil {
		t.Fatal("nonvideo limiter accepted")
	}
}

func TestTruePeakLimiterMode(t *testing.T) {
	p := designFixture(t)
	p.VideoProject = true
	on := true
	p.MasterLimiter = &on
	mode := "true-peak"
	p.MasterLimiterMode = &mode
	raw, err := json.Marshal(p)
	var reopened Project
	if err != nil || json.Unmarshal(raw, &reopened) != nil || reopened.MasterLimiterMode == nil || *reopened.MasterLimiterMode != mode || reopened.Validate() != nil {
		t.Fatal("true peak round trip")
	}
	for _, bad := range []string{"sample", "", "unknown"} {
		p.MasterLimiterMode = &bad
		if p.Validate() == nil {
			t.Fatal("unsupported limiter mode", bad)
		}
	}
	p.MasterLimiterMode = &mode
	for _, enabled := range []*bool{nil, new(bool)} {
		p.MasterLimiter = enabled
		if p.Validate() == nil {
			t.Fatal("limiter mode without enable")
		}
	}
	p.MasterLimiter = &on
	p.VideoProject = false
	if p.Validate() == nil {
		t.Fatal("nonvideo mode accepted")
	}
}
