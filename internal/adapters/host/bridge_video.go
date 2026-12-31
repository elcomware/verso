//go:build !server && !android && !ios

package host

import (
	"github.com/elcomware/verso/internal/adapters/ffmpeg"
	"github.com/elcomware/verso/internal/adapters/native"
	"github.com/elcomware/verso/internal/domain/telemetry"
	"github.com/elcomware/verso/internal/domain/video"
	"github.com/elcomware/verso/internal/ports"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Desktop only. Wails sees the suggested filename, timing, audio and frame chunks.
// The save picker supplies the destination. FFmpeg is never bundled.
func (b *Bridge) BeginVideo(name string, width, height, frames, fps int) (bool, error) {
	spec := video.Spec{Width: width, Height: height, Frames: frames, FPS: fps}
	ok, err := b.output.BeginVideo(name, spec, desktopEncoder)
	return ok, b.failure(telemetry.VideoOpenFailed, err)
}

func desktopEncoder(path string) ports.VideoEncoder {
	return ffmpeg.Encoder{Destination: path}
}

func (b *Bridge) DesktopVideoAvailable() bool { return ffmpeg.Available() }

func (b *Bridge) BeginVideoWithAudio(name string, width, height, frames, fps, channels int) (bool, error) {
	spec := video.Spec{Width: width, Height: height, Frames: frames, FPS: fps}
	ok, err := b.output.BeginVideoWithAudio(name, spec, channels, desktopEncoder)
	return ok, b.failure(telemetry.VideoOpenFailed, err)
}

func (b *Bridge) AppendVideoAudio(offset int, data string) error {
	return b.failure(telemetry.VideoWriteFailed, b.output.AppendVideoAudio(offset, data))
}

func (b *Bridge) AppendVideo(index, offset int, data string) error {
	return b.failure(telemetry.VideoWriteFailed, b.output.AppendVideo(index, offset, data))
}
func (b *Bridge) CommitFrame(index int) error {
	return b.failure(telemetry.VideoWriteFailed, b.output.CommitFrame(index))
}
func (b *Bridge) FinishVideo() error {
	return b.failure(telemetry.VideoFinishFailed, b.output.FinishVideo())
}
func (b *Bridge) AbortVideo() { b.output.AbortVideo() }

func (b *Bridge) TakeVideoReceipt() (native.VideoReceipt, error) {
	return b.output.TakeVideoReceipt()
}

func (b *Bridge) OpenSavedVideo(id string, folder bool) error {
	path, err := b.output.VideoDestination(id, folder)
	if err != nil {
		return err
	}
	return application.Get().Browser.OpenFile(path)
}
