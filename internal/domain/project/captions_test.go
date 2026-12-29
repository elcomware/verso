package project

import (
	"encoding/json"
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
