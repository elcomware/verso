//go:build linux && !android

package ffmpeg

import (
	"bytes"
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"testing"

	"github.com/elcomware/social-studio/internal/application"
)

// Inject a partial second write at the stream boundary. Never fill a volume
// or change a process limit, even if the tests run against an installed app.
type limitedFrameWriter struct {
	left int
}

func (w *limitedFrameWriter) Write(frame []byte) (int, error) {
	if len(frame) > w.left {
		n := w.left
		w.left = 0
		return n, syscall.ENOSPC
	}
	w.left -= len(frame)
	return len(frame), nil
}

func TestVideoStreamENOSPC(t *testing.T) {
	spec := application.VideoSpec{Width: 128, Height: 128, FPS: 30, Frames: 3}
	size := spec.Width * spec.Height * 4
	calls := 0
	render := func(_ context.Context, i int, _ []byte) error {
		if calls != i {
			t.Fatalf("render %d after %d calls", i, calls)
		}
		calls++
		return nil
	}
	if err := stream(t.Context(), &limitedFrameWriter{left: size + 1}, spec, render); !errors.Is(err, syscall.ENOSPC) || calls != 2 {
		t.Fatalf("partial frame error = %v, rendered %d", err, calls)
	}
	calls = 0
	var buf bytes.Buffer
	if err := stream(t.Context(), &buf, spec, render); err != nil || calls != spec.Frames || buf.Len() != size*spec.Frames {
		t.Fatalf("retry error = %v, rendered %d, wrote %d", err, calls, buf.Len())
	}
}

func TestEncoderStagingENOSPC(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("TMPDIR", dir)
	const original = "previous export"
	path := filepath.Join(dir, "clip.mp4")
	if err := os.WriteFile(path, []byte(original), 0600); err != nil {
		t.Fatal(err)
	}
	encoder := Encoder{Destination: path}

	// Without opt-in we only need executable discovery. Audio staging fails
	// before starting the child. The placeholder must never be executed.
	real := os.Getenv("STUDIO_FFMPEG_TEST") == "1"
	if !real {
		bin := t.TempDir()
		if err := os.WriteFile(filepath.Join(bin, "ffmpeg"), nil, 0700); err != nil {
			t.Fatal(err)
		}
		t.Setenv("PATH", bin)
	}
	spec := application.VideoSpec{Width: 128, Height: 128, FPS: 30, Frames: 3}
	pcm := make([]byte, application.PCMSampleRate/spec.FPS*2)
	reads := 0
	spec.Audio = &application.PCMSource{Channels: 1, Read: func(context.Context) ([]byte, error) {
		reads++
		if reads == 1 {
			return pcm, nil
		}
		// Confirm both real staging paths exist and the first PCM block
		// reached disk, then inject the error on the second input block.
		audio, err := filepath.Glob(filepath.Join(dir, "studio-mix-*", "audio.pcm"))
		if err != nil || len(audio) != 1 {
			t.Fatalf("audio staging: %v %v", audio, err)
		}
		info, err := os.Stat(audio[0])
		if err != nil || info.Size() != int64(len(pcm)) {
			t.Fatalf("first PCM block: %v %v", info, err)
		}
		video, err := filepath.Glob(filepath.Join(dir, ".studio-mp4-*"))
		if err != nil || len(video) != 1 {
			t.Fatalf("MP4 staging: %v %v", video, err)
		}
		return nil, syscall.ENOSPC
	}}
	check := func(keep bool) {
		t.Helper()
		entries, err := os.ReadDir(dir)
		if err != nil || len(entries) != 1 || entries[0].Name() != "clip.mp4" {
			t.Fatalf("partial files: %v %v", entries, err)
		}
		b, err := os.ReadFile(path)
		if err != nil || len(b) == 0 || (string(b) == original) != keep {
			t.Fatalf("unexpected destination after export, keep=%v, err=%v", keep, err)
		}
	}
	err := encoder.Encode(t.Context(), spec, func(context.Context, int, []byte) error { t.Fatal("rendered after failed audio staging"); return nil })
	if !errors.Is(err, syscall.ENOSPC) || reads != 2 {
		t.Fatalf("staging error = %v, reads = %d", err, reads)
	}
	check(true)
	if !real {
		return
	}

	// Repeat with a live child and fail after it accepts the first frame.
	spec.Audio.Read = func(context.Context) ([]byte, error) { return pcm, nil }
	render := func(_ context.Context, i int, frame []byte) error {
		for j := 3; j < len(frame); j += 4 {
			frame[j] = 255
		}
		return nil
	}
	err = encoder.Encode(t.Context(), spec, func(ctx context.Context, i int, frame []byte) error {
		if i == 1 {
			return syscall.ENOSPC
		}
		return render(ctx, i, frame)
	})
	if !errors.Is(err, syscall.ENOSPC) {
		t.Fatalf("mid-export error = %v", err)
	}
	check(true)
	if err := encoder.Encode(t.Context(), spec, render); err != nil {
		t.Fatal(err)
	}
	check(false)
	raw, err := exec.CommandContext(t.Context(), "ffmpeg", "-v", "error", "-threads", "1", "-filter_threads", "1", "-i", path, "-map", "0:v:0", "-pix_fmt", "rgba", "-f", "rawvideo", "pipe:1").Output()
	if err != nil || len(raw) != spec.Width*spec.Height*4*spec.Frames {
		t.Fatalf("retry decode: %d bytes, %v", len(raw), err)
	}
}
