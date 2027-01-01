package articles

import (
	"strings"
	"testing"
)

func TestMediaTranscript(t *testing.T) {
	block := Block{ID: "recording", Kind: "audio", Alt: "Recording", URL: "https://example.test/cue", Caption: "Short caption", Transcript: "Line one\nLine two"}
	if !block.valid(true) {
		t.Fatal("author-entered transcript must be accepted with independent caption")
	}
	for _, invalid := range []Block{
		{ID: "paragraph", Kind: "paragraph", Text: "Text", Transcript: "Not media"},
		{ID: "bad", Kind: "audio", Alt: "Recording", URL: "https://example.test/cue", Transcript: "invalid\x00control"},
		{ID: "long", Kind: "audio", Alt: "Recording", URL: "https://example.test/cue", Transcript: strings.Repeat("x", 16001)},
	} {
		if invalid.valid(true) {
			t.Fatalf("invalid transcript accepted for %s", invalid.ID)
		}
	}
}
