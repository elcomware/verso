// Package video describes export dimensions, timing and PCM audio.
package video

const (
	MaxScenes  = 150
	MaxSeconds = 1200
)

// Spec describes a constant-rate desktop export. H.264 in
// 4:2:0 requires even dimensions. Mixed-rate projects use the existing
// variable-rate browser exporter.
type Spec struct {
	Width, Height int
	Frames, FPS   int
	AudioChannels int // zero for silent video
}

func (s Spec) Valid() bool {
	if s.AudioChannels < 0 || s.AudioChannels > 2 {
		return false
	}
	switch s.FPS {
	case 24, 25, 30, 50, 60:
	default:
		return false
	}
	side := func(v int) bool { return v >= 128 && v <= 4096 && v%2 == 0 }
	return side(s.Width) && side(s.Height) && s.Frames > 0 && s.Frames <= MaxSeconds*s.FPS
}

const PCMSampleRate = 48000

// PCMBytes is exact because every accepted frame rate divides PCMSampleRate.
// Silent or invalid specifications have no audio payload.
func (s Spec) PCMBytes() int {
	if s.AudioChannels == 0 || !s.Valid() {
		return 0
	}
	return s.Frames * (PCMSampleRate / s.FPS) * s.AudioChannels * 2
}
