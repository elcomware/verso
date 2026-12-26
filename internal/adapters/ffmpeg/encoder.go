// Package ffmpeg is an optional desktop adapter for an existing local binary.
// Only the desktop Wails bridge supplies a destination and frames.
package ffmpeg

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/elcomware/social-studio/internal/application"
)

var ErrUnavailable = errors.New("local FFmpeg is unavailable")

// Destination comes from a trusted desktop picker that has confirmed any
// overwrite. No filenames, codecs, executable paths or flags come from a project.
type Encoder struct {
	Destination string
}

var _ application.VideoEncoder = Encoder{}

func (e Encoder) Encode(ctx context.Context, s application.VideoSpec, render application.RenderFrame) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if !s.Valid() || render == nil || !filepath.IsAbs(e.Destination) || !strings.EqualFold(filepath.Ext(e.Destination), ".mp4") {
		return errors.New("invalid desktop video export")
	}
	binary, err := exec.LookPath("ffmpeg")
	if err != nil {
		return ErrUnavailable
	}
	file, err := os.CreateTemp(filepath.Dir(e.Destination), ".studio-mp4-*")
	if err != nil {
		return err
	}
	defer func() {
		file.Close()
		os.Remove(file.Name())
	}()

	// Pipe both ways, keeping file access and the atomic commit in Go. A
	// fragmented MP4 can be written to stdout without seeking or buffering.
	cmd := exec.CommandContext(ctx, binary,
		"-nostdin", "-hide_banner", "-loglevel", "error", "-filter_threads", "1",
		"-f", "rawvideo", "-pixel_format", "rgba", "-video_size", fmt.Sprintf("%dx%d", s.Width, s.Height),
		"-framerate", strconv.Itoa(s.FPS), "-i", "pipe:0", "-an", "-c:v", "libx264",
		"-preset", "veryfast", "-threads", "2", "-crf", "20", "-pix_fmt", "yuv420p",
		"-bf", "0", "-fps_mode", "passthrough", "-movflags", "+frag_keyframe+empty_moov+default_base_moof",
		"-f", "mp4", "pipe:1")
	cmd.Stdout = file
	input, err := cmd.StdinPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		input.Close()
		if ctx.Err() != nil {
			return ctx.Err()
		}
		return err
	}
	writeErr := stream(ctx, input, s, render)
	if writeErr != nil {
		_ = cmd.Process.Kill()
	}
	closeErr := input.Close()
	waitErr := cmd.Wait()
	if err := ctx.Err(); err != nil {
		return err
	}
	if writeErr != nil {
		return writeErr
	}
	if waitErr != nil {
		return fmt.Errorf("local FFmpeg failed to encode H.264: %w", waitErr)
	}
	if closeErr != nil {
		return closeErr
	}
	info, err := file.Stat()
	if err != nil {
		return err
	}
	if info.Size() == 0 || info.Size() > 2<<30 {
		return errors.New("invalid MP4 output size")
	}
	if err := file.Sync(); err != nil {
		return err
	}
	if err := file.Close(); err != nil {
		return err
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	return os.Rename(file.Name(), e.Destination)
}

func stream(ctx context.Context, dst io.Writer, s application.VideoSpec, render application.RenderFrame) error {
	frame := make([]byte, s.Width*s.Height*4)
	for i := 0; i < s.Frames; i++ {
		if err := ctx.Err(); err != nil {
			return err
		}
		if err := render(ctx, i, frame); err != nil {
			return err
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		n, err := dst.Write(frame)
		if err != nil {
			return fmt.Errorf("writing video frame %d: %w", i, err)
		}
		if n != len(frame) {
			return io.ErrShortWrite
		}
	}
	return nil
}
