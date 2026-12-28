package ports

import (
	"context"

	"github.com/elcomware/verso/internal/domain/video"
)

// ReadPCM supplies signed 16-bit little-endian, interleaved 48 kHz audio.
// A block is valid until the next read. Silent exports supply a nil reader.
type ReadPCM func(context.Context) ([]byte, error)

// RenderFrame fills one borrowed buffer of tightly packed, opaque RGBA pixels
// in row order. Renderers must honour cancellation and must not keep the slice.
type RenderFrame func(ctx context.Context, index int, rgba []byte) error

// VideoEncoder requests each frame once, in order. It publishes the result
// only after the last frame is accepted and the encoder finishes successfully.
type VideoEncoder interface {
	Encode(context.Context, video.Spec, RenderFrame, ReadPCM) error
}
