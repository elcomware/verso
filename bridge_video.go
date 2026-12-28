//go:build !server && !android && !ios

package main

import (
	"github.com/elcomware/verso/internal/adapters/ffmpeg"
	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/diagnostics"
)

// Desktop only. Wails sees the suggested filename, timing, audio and frame chunks.
// The save picker supplies the destination. FFmpeg is never bundled.
func (b *Bridge) BeginVideo(name string, width, height, frames, fps int) (bool, error) {
	spec := application.VideoSpec{Width: width, Height: height, Frames: frames, FPS: fps}
	ok, err := b.output.BeginVideo(name, spec, desktopEncoder)
	return ok, b.failure(diagnostics.VideoOpenFailed, err)
}

func desktopEncoder(path string) application.VideoEncoder {
	return ffmpeg.Encoder{Destination: path}
}

func (b *Bridge) DesktopVideoAvailable() bool { return ffmpeg.Available() }

func (b *Bridge) BeginVideoWithAudio(name string, width, height, frames, fps, channels int) (bool, error) {
	spec := application.VideoSpec{Width: width, Height: height, Frames: frames, FPS: fps}
	ok, err := b.output.BeginVideoWithAudio(name, spec, channels, desktopEncoder)
	return ok, b.failure(diagnostics.VideoOpenFailed, err)
}

func (b *Bridge) AppendVideoAudio(offset int, data string) error {
	return b.failure(diagnostics.VideoWriteFailed, b.output.AppendVideoAudio(offset, data))
}

func (b *Bridge) AppendVideo(index, offset int, data string) error {
	return b.failure(diagnostics.VideoWriteFailed, b.output.AppendVideo(index, offset, data))
}
func (b *Bridge) CommitFrame(index int) error {
	return b.failure(diagnostics.VideoWriteFailed, b.output.CommitFrame(index))
}
func (b *Bridge) FinishVideo() error {
	return b.failure(diagnostics.VideoFinishFailed, b.output.FinishVideo())
}
func (b *Bridge) AbortVideo() { b.output.AbortVideo() }
