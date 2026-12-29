package syncservice

import (
	"math"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/ports/projectsync"
)

func TestAudioSlotsRequireExplicitSharing(t *testing.T) {
	legacy := projectsync.Piece{Metadata: projectsync.Metadata{Size: 3, Hash: strings.Repeat("a", 64), MIME: "audio/wav", Gain: 0.25}, Data: []byte("raw")}
	if !CanUpload(legacy, "audio", 0) || CanUpload(legacy, "voice", 0) || CanUpload(legacy, "audio-2", 0) {
		t.Fatal("legacy slot compatibility")
	}
	p := legacy
	p.AudioMix = projectsync.AudioMix{Approved: true, Start: 1, TrimStart: .45, TrimEnd: 1.5, FadeIn: .3, FadeOut: .4}
	for _, slot := range []string{"audio", "voice", "effects", "audio-2", "voice-2", "effects-2", "audio-3", "voice-3", "effects-3", "audio-4", "voice-4", "effects-4", "pending-audio", "pending-voice-2", "pending-effects-4"} {
		p.ShareAudio = false
		if CanUpload(p, slot, 0) || !p.Fits(slot, 0) {
			t.Fatalf("%s must request explicit send consent", slot)
		}
		p.ShareAudio = true
		if !CanUpload(p, slot, 0) {
			t.Fatal("refused authorised audio")
		}
		for _, bad := range []projectsync.AudioMix{{Start: .5}, {Approved: true, FadeOut: -1}, {Approved: true, FadeIn: math.NaN()}, {Approved: true, Start: 601}, {Approved: true, TrimStart: 599, TrimEnd: 1}} {
			q := p
			q.AudioMix = bad
			if CanUpload(q, slot, 0) {
				t.Fatalf("invalid mix: %+v", bad)
			}
		}
	}
	for _, slot := range []string{"audio-1", "voice-5", "effects-0", "soundtrack", "pending-pending-audio", "pending-video-a", "mix"} {
		if CanUpload(p, slot, 0) {
			t.Fatal("unexpected track", slot)
		}
	}
	for _, name := range []string{"..", "../clip.wav", "dir\\clip.wav", "clip\n.wav", strings.Repeat("x", 256)} {
		p.Name = name
		if CanUpload(p, "effects", 0) {
			t.Fatalf("unexpected filename %q", name)
		}
	}
	p.Name = ""
	p.MIME = "video/webm"
	p.Gain = 0
	if CanUpload(p, "video-clip", 0) || CanUpload(p, "voice", 0) {
		t.Fatal("recording mixed into the wrong slot")
	}
}
