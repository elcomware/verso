package application

import "context"

// PCMSource supplies the approved mix as signed 16-bit little-endian,
// interleaved 48 kHz samples. A block is valid until the next read.
type PCMSource struct {
	Channels int
	Read     func(context.Context) ([]byte, error)
}

// VideoSpec describes a constant-rate desktop export. H.264 in
// 4:2:0 requires even dimensions. Mixed-rate projects use the existing
// variable-rate browser exporter.
type VideoSpec struct {
	Width, Height int
	Frames, FPS   int
	Audio         *PCMSource
}

func (s VideoSpec) Valid() bool {
	if a := s.Audio; a != nil && (a.Channels < 1 || a.Channels > 2 || a.Read == nil) {
		return false
	}
	switch s.FPS {
	case 24, 25, 30, 50, 60:
	default:
		return false
	}
	side := func(v int) bool { return v >= 128 && v <= 4096 && v%2 == 0 }
	return side(s.Width) && side(s.Height) && s.Frames > 0 && s.Frames <= 20*15*s.FPS
}

const PCMSampleRate = 48000

// PCMBytes is exact because every accepted frame rate divides PCMSampleRate.
// Obtain the length only after validating dimensions and duration.
func (s VideoSpec) PCMBytes() int {
	if s.Audio == nil {
		return 0
	}
	return s.Frames * (PCMSampleRate / s.FPS) * s.Audio.Channels * 2
}

// RenderFrame fills one borrowed buffer of tightly packed, opaque RGBA pixels
// in row order. Renderers must honour cancellation and must not keep the slice.
type RenderFrame func(ctx context.Context, index int, rgba []byte) error

// VideoEncoder requests each frame once, in order. It publishes the result
// only after the last frame is accepted and the encoder finishes successfully.
type VideoEncoder interface {
	Encode(context.Context, VideoSpec, RenderFrame) error
}
