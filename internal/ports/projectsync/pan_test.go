package projectsync

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestTrackPolarity(t *testing.T) {
	var old AudioMix
	if err := json.Unmarshal([]byte(`{"approved":true}`), &old); err != nil || bool(old.PolarityInverted) {
		t.Fatal("legacy bypass")
	}
	legacy, _ := json.Marshal(old)
	if strings.Contains(string(legacy), "polarityInverted") {
		t.Fatal(string(legacy))
	}
	for _, bad := range []string{"null", "1", `"true"`, "{}"} {
		var mix AudioMix
		if json.Unmarshal([]byte(`{"approved":true,"polarityInverted":`+bad+`}`), &mix) == nil {
			t.Fatal(bad)
		}
	}
	var next AudioMix
	if err := json.Unmarshal([]byte(`{"approved":true,"polarityInverted":true}`), &next); err != nil || !next.valid("voice") || !bool(next.PolarityInverted) {
		t.Fatal("inverted track")
	}
	oldManifest := NewMix([]MixTrack{{Slot: "voice", Metadata: Metadata{AudioMix: old, Size: 3, Hash: strings.Repeat("a", 64), MIME: "audio/wav"}}}, true)
	nextManifest := NewMix([]MixTrack{{Slot: "voice", Metadata: Metadata{AudioMix: next, Size: 3, Hash: strings.Repeat("a", 64), MIME: "audio/wav"}}}, true)
	if oldManifest.Version == nextManifest.Version || !nextManifest.Valid(false) {
		t.Fatal("mix version did not track polarity")
	}
}

func TestTrackBalance(t *testing.T) {
	for _, tc := range []struct {
		raw   string
		valid bool
	}{
		{`{"approved":true}`, true},
		{`{"approved":true,"pan":0.75}`, true},
		{`{"approved":true,"pan":-1}`, true},
		{`{"approved":true,"pan":1.01}`, false},
		{`{"approved":true,"pan":-2}`, false},
	} {
		var mix AudioMix
		if err := json.Unmarshal([]byte(tc.raw), &mix); err != nil || mix.valid("voice") != tc.valid {
			t.Errorf("bad track validation: %s", tc.raw)
		}
	}
}
