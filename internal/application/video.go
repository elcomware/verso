package application

import "context"

// VideoSpec describes a silent, constant-rate desktop export. H.264 in
// 4:2:0 requires even dimensions. Mixed-rate projects use the existing
// variable-rate browser exporter.
type VideoSpec struct {
	Width, Height int
	Frames, FPS   int
}

func (s VideoSpec) Valid() bool {
	switch s.FPS {
	case 24, 25, 30, 50, 60:
	default:
		return false
	}
	side := func(v int) bool { return v >= 128 && v <= 4096 && v%2 == 0 }
	return side(s.Width) && side(s.Height) && s.Frames > 0 && s.Frames <= 20*15*s.FPS
}

// RenderFrame fills one borrowed buffer of tightly packed, opaque RGBA pixels
// in row order. Renderers must honour cancellation and must not keep the slice.
type RenderFrame func(ctx context.Context, index int, rgba []byte) error

// VideoEncoder requests each frame once, in order. It publishes the result
// only after the last frame is accepted and the encoder finishes successfully.
type VideoEncoder interface {
	Encode(context.Context, VideoSpec, RenderFrame) error
}
