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

	"github.com/elcomware/verso/internal/domain/video"
	"github.com/elcomware/verso/internal/ports"
)

var ErrUnavailable = errors.New("local FFmpeg is unavailable")

// Available only reports discovery. Encoder support is checked at use.
func Available() bool {
	_, err := exec.LookPath("ffmpeg")
	return err == nil
}

// Destination comes from a trusted desktop picker that has confirmed any
// overwrite. No filenames, codecs, executable paths or flags come from a project.
type Encoder struct {
	Destination string
}

var _ ports.VideoEncoder = Encoder{}

func (e Encoder) Encode(ctx context.Context, s video.Spec, render ports.RenderFrame, audio ports.ReadPCM) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if !s.Valid() || render == nil || (s.AudioChannels > 0) != (audio != nil) ||
		!filepath.IsAbs(e.Destination) || !strings.EqualFold(filepath.Ext(e.Destination), ".mp4") {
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

	// Keep the raw video on stdin. A private, temporary PCM file makes a
	// second input available on Windows as well as Unix without named pipes.
	args := []string{
		"-nostdin", "-hide_banner", "-loglevel", "error", "-filter_threads", "1",
		"-f", "rawvideo", "-pixel_format", "rgba", "-video_size", fmt.Sprintf("%dx%d", s.Width, s.Height),
		"-framerate", strconv.Itoa(s.FPS), "-i", "pipe:0",
	}
	flags := "+frag_keyframe+empty_moov+default_base_moof"
	if audio == nil {
		args = append(args, "-an")
	} else {
		dir, err := os.MkdirTemp("", "studio-mix-*")
		if err != nil {
			return err
		}
		defer os.RemoveAll(dir)
		path := filepath.Join(dir, "audio.pcm")
		if err := writeMix(ctx, path, s, audio); err != nil {
			return err
		}
		args = append(args, "-f", "s16le", "-ar", strconv.Itoa(video.PCMSampleRate),
			"-ac", strconv.Itoa(s.AudioChannels), "-i", path, "-map", "0:v:0", "-map", "1:a:0",
			"-c:a", "aac", "-b:a", "128k")
		// Preserve the edit list for AAC encoder priming. Without it FFmpeg
		// stretches the first video frame by one 1024-sample audio packet.
		flags = "+frag_keyframe+delay_moov+default_base_moof"
	}
	args = append(args, "-c:v", "libx264", "-preset", "veryfast", "-threads", "2", "-crf", "20",
		"-pix_fmt", "yuv420p", "-bf", "0", "-fps_mode", "passthrough", "-movflags", flags, "-f", "mp4", "pipe:1")
	cmd := exec.CommandContext(ctx, binary, args...)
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
		return fmt.Errorf("local FFmpeg failed to encode MP4: %w", waitErr)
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

func stream(ctx context.Context, dst io.Writer, s video.Spec, render ports.RenderFrame) error {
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

func writeMix(ctx context.Context, path string, s video.Spec, audio ports.ReadPCM) error {
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return err
	}
	defer file.Close()
	for left := s.PCMBytes(); left > 0; {
		if err := ctx.Err(); err != nil {
			return err
		}
		data, err := audio(ctx)
		if err != nil {
			return err
		}
		if len(data) == 0 || len(data) > left || len(data)%(2*s.AudioChannels) != 0 {
			return errors.New("invalid desktop audio block")
		}
		if _, err := file.Write(data); err != nil {
			return err
		}
		left -= len(data)
	}
	return file.Close()
}
