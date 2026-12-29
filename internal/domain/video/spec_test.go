package video_test

import (
	"testing"

	"github.com/elcomware/verso/internal/domain/video"
)

func TestExportDurationAndAudioSize(t *testing.T) {
	for _, fps := range []int{24, 25, 30, 50, 60} {
		for _, channels := range []int{0, 1, 2} {
			spec := video.Spec{Width: 128, Height: 4096, Frames: 1200 * fps, FPS: fps, AudioChannels: channels}
			if !spec.Valid() || spec.PCMBytes() != 1200*48000*channels*2 {
				t.Fatalf("invalid duration or PCM size for %+v", spec)
			}
			spec.Frames++
			if spec.Valid() || spec.PCMBytes() != 0 {
				t.Fatalf("accepted excess duration %+v", spec)
			}
		}
	}
}

func TestInvalidFormatHasNoAudioPayload(t *testing.T) {
	base := video.Spec{Width: 1280, Height: 720, Frames: 30, FPS: 30, AudioChannels: 2}
	for _, change := range []func(*video.Spec){
		func(s *video.Spec) { s.Width = 127 },
		func(s *video.Spec) { s.Width = 1281 },
		func(s *video.Spec) { s.Height = 4098 },
		func(s *video.Spec) { s.FPS = 0 },
		func(s *video.Spec) { s.FPS = 29 },
		func(s *video.Spec) { s.Frames = 0 },
		func(s *video.Spec) { s.AudioChannels = -1 },
		func(s *video.Spec) { s.AudioChannels = 3 },
	} {
		spec := base
		change(&spec)
		if spec.Valid() || spec.PCMBytes() != 0 {
			t.Fatalf("accepted invalid format %+v", spec)
		}
	}
}
