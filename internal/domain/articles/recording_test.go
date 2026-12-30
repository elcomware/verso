package articles

import "testing"

func TestRecordingRequiresMatchingKindAndLocalBytes(t *testing.T) {
	const src = "data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=="
	b := Block{Kind: "audio", Alt: "Cue", Src: src}
	if !b.valid(true) {
		t.Fatal("local WAV rejected")
	}
	for _, bad := range []Block{{Kind: "video", Src: src}, {Kind: "audio", Src: src[:len(src)-4]}, {Kind: "audio", Src: "https://example.org/"}, {Kind: "button", Src: src}} {
		if bad.valid(false) {
			t.Errorf("accepted invalid %s source", bad.Kind)
		}
	}
}
