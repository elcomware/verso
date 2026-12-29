package ffmpeg

import (
	"bytes"
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"
	"testing"

	"github.com/elcomware/verso/internal/domain/video"
)

func TestNoEncoderRequired(t *testing.T) {
	root := t.TempDir()
	t.Setenv("PATH", root)
	valid := video.Spec{Width: 1080, Height: 1920, Frames: 150, FPS: 30}
	e := Encoder{Destination: filepath.Join(root, "clip.mp4")}
	renderer := func(context.Context, int, []byte) error { t.Fatal("unexpected renderer call"); return nil }
	if err := e.Encode(t.Context(), valid, renderer, nil); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("missing binary: %v", err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if err := e.Encode(ctx, valid, renderer, nil); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled: %v", err)
	}
	for _, target := range []string{"../../movie.mp4", "clip.mp4", filepath.Join(root, "clip.txt")} {
		if err := (Encoder{Destination: target}).Encode(t.Context(), valid, renderer, nil); err == nil || errors.Is(err, ErrUnavailable) {
			t.Errorf("unsafe destination %q", target)
		}
	}
	if err := e.Encode(t.Context(), valid, nil, nil); err == nil || errors.Is(err, ErrUnavailable) {
		t.Fatal("nil renderer")
	}
	read := func(context.Context) ([]byte, error) { t.Fatal("unexpected audio read"); return nil, nil }
	if err := e.Encode(t.Context(), valid, renderer, read); err == nil || errors.Is(err, ErrUnavailable) {
		t.Fatal("silent export accepted an audio source")
	}
	for _, mutate := range []func(*video.Spec){
		func(s *video.Spec) { s.Width = 0 },
		func(s *video.Spec) { s.Height = 1921 },
		func(s *video.Spec) { s.Width = 4098 },
		func(s *video.Spec) { s.FPS = 0 },
		func(s *video.Spec) { s.Frames = 0 },
		func(s *video.Spec) { s.Frames = video.MaxSeconds*s.FPS + 1 },
		func(s *video.Spec) { s.AudioChannels = 1 },
	} {
		bad := valid
		mutate(&bad)
		if err := e.Encode(t.Context(), bad, renderer, nil); err == nil || errors.Is(err, ErrUnavailable) {
			t.Errorf("invalid dimensions, timing or duration accepted: %+v", bad)
		}
	}
	if files, err := os.ReadDir(root); err != nil || len(files) > 0 {
		t.Fatal("files left behind after failed validation")
	}
}

type shortSink struct{}

func (shortSink) Write(buf []byte) (int, error) { return len(buf) - 1, nil }

func TestSequentialFrames(t *testing.T) {
	spec := video.Spec{Width: 128, Height: 128, Frames: 3, FPS: 30}
	var first *byte
	next := 0
	frame := func(ctx context.Context, index int, rgba []byte) error {
		if index != next || len(rgba) != 128*128*4 {
			t.Fatal("out of order or invalid frame size")
		}
		if first == nil {
			first = &rgba[0]
		} else if first != &rgba[0] {
			t.Fatal("frame not reused")
		}
		rgba[0] = byte(index + 1)
		next++
		return nil
	}
	var output bytes.Buffer
	if err := stream(t.Context(), &output, spec, frame); err != nil {
		t.Fatal(err)
	}
	if output.Len() != 128*128*4*3 || next != 3 {
		t.Fatal("wrong number of frames")
	}
	for i := 0; i < 3; i++ {
		if output.Bytes()[i*128*128*4] != byte(i+1) {
			t.Fatal("duplicate or missing frame")
		}
	}
	failure := errors.New("renderer failed")
	if err := stream(t.Context(), io.Discard, spec, func(context.Context, int, []byte) error { return failure }); !errors.Is(err, failure) {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	output.Reset()
	if err := stream(ctx, &output, spec, func(context.Context, int, []byte) error { cancel(); return nil }); !errors.Is(err, context.Canceled) || output.Len() != 0 {
		t.Fatal("cancelled frame written")
	}
	if err := stream(t.Context(), shortSink{}, spec, func(context.Context, int, []byte) error { return nil }); !errors.Is(err, io.ErrShortWrite) {
		t.Fatal(err)
	}
}
