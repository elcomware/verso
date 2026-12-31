//go:build !android && !ios

package native

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/adapters/ffmpeg"
	"github.com/elcomware/verso/internal/domain/video"
	"github.com/elcomware/verso/internal/ports"
)

type frameSink func(context.Context, video.Spec, ports.RenderFrame) error

func (f frameSink) Encode(ctx context.Context, s video.Spec, render ports.RenderFrame, _ ports.ReadPCM) error {
	return f(ctx, s, render)
}

func pngBytes(t *testing.T, w int, c color.NRGBA) []byte {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, w, 128))
	draw.Draw(img, img.Bounds(), image.NewUniform(c), image.Point{}, draw.Src)
	var raw bytes.Buffer
	if err := png.Encode(&raw, img); err != nil {
		t.Fatal(err)
	}
	return raw.Bytes()
}

func feed(t *testing.T, e *Exporter, i int, b []byte) {
	t.Helper()
	split := len(b) / 2
	for k, chunk := range [][]byte{b[:split], b[split:]} {
		if err := e.AppendVideo(i, k*split, base64.StdEncoding.EncodeToString(chunk)); err != nil {
			t.Fatal(err)
		}
	}
	if err := e.CommitFrame(i); err != nil {
		t.Fatal(err)
	}
}

func TestVideoProtocol(t *testing.T) {
	dir := t.TempDir()
	dest := filepath.Join(dir, "out.mp4")
	spec := video.Spec{Width: 128, Height: 128, Frames: 2, FPS: 24}
	red := pngBytes(t, 128, color.NRGBA{R: 255, A: 255})
	encode := base64.StdEncoding.EncodeToString
	e := &Exporter{Choose: func(name string) (string, error) { return dest, nil }}
	defer e.Abort()
	var pixels []byte
	sink := func(string) ports.VideoEncoder {
		return frameSink(func(ctx context.Context, s video.Spec, render ports.RenderFrame) error {
			rgba := make([]byte, s.Width*s.Height*4)
			for i := 0; i < s.Frames; i++ {
				if err := render(ctx, i, rgba); err != nil {
					return err
				}
				pixels = append(pixels, rgba[:4]...)
			}
			return nil
		})
	}
	begin := func() {
		t.Helper()
		if ok, err := e.BeginVideo("out.mp4", spec, sink); err != nil || !ok {
			t.Fatal(ok, err)
		}
	}
	for _, name := range []string{"file.jpg", "../file.mp4", "/abs.mp4", "not/a/movie.mp4"} {
		if ok, err := e.BeginVideo(name, spec, sink); err == nil || ok {
			t.Fatal("invalid name", name)
		}
	}
	if ok, err := e.BeginVideo("out.mp4", video.Spec{}, sink); err == nil || ok {
		t.Fatal("invalid spec")
	}
	for _, op := range []func() error{
		func() error { return e.AppendVideo(0, 1, "YQ==") },
		func() error { return e.AppendVideo(0, 0, "bad*") },
		func() error { return e.AppendVideo(0, 0, strings.Repeat("AAAA", 122881)) },
		func() error { return e.AppendVideo(0, 0, strings.Repeat("AAAA", 110000)) },
		func() error { return e.AppendVideo(1, 0, encode(red)) },
		func() error { return e.CommitFrame(0) },
		func() error { return e.FinishVideo() },
	} {
		begin()
		if !errors.Is(op(), errVideo) || e.video != nil {
			t.Fatal("invalid sequence did not abort")
		}
	}
	for _, input := range [][]byte{[]byte("not png"), red[:len(red)-1], append(bytes.Clone(red), 0), pngBytes(t, 130, color.NRGBA{A: 255}), pngBytes(t, 128, color.NRGBA{A: 127})} {
		begin()
		if err := e.AppendVideo(0, 0, encode(input)); err != nil {
			t.Fatal(err)
		}
		if !errors.Is(e.CommitFrame(0), errVideo) || e.video != nil {
			t.Fatal("malformed frame accepted")
		}
	}
	begin()
	if ok, err := e.Begin("other.png", 3); ok || err == nil {
		t.Fatal("second export")
	}
	if ok, err := e.BeginVideo("other.mp4", spec, sink); ok || err == nil {
		t.Fatal("second video")
	}
	feed(t, e, 0, red)
	feed(t, e, 1, pngBytes(t, 128, color.NRGBA{B: 255, A: 255}))
	if len(pixels) != 4 {
		t.Fatal("final frame committed before finish")
	}
	if err := e.FinishVideo(); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(pixels, []byte{255, 0, 0, 255, 0, 0, 255, 255}) {
		t.Fatal(pixels)
	}
	if err := e.FinishVideo(); !errors.Is(err, errNoVideo) {
		t.Fatal("duplicate finish")
	}
	e.Choose = func(string) (string, error) { return "", context.Canceled }
	if ok, err := e.BeginVideo("out.mp4", spec, sink); ok || err != nil {
		t.Fatal("picker cancellation", err)
	}
	if err := os.WriteFile(dest, []byte("keep"), 0600); err != nil {
		t.Fatal(err)
	}
	e.Choose = func(string) (string, error) { return strings.TrimSuffix(dest, ".mp4"), nil }
	if ok, err := e.BeginVideo("out.mp4", spec, sink); ok || err == nil {
		t.Fatal("implicit overwrite")
	}
}

func TestAbortWhileEncoderBusy(t *testing.T) {
	entered := make(chan struct{})
	encoder := func(string) ports.VideoEncoder {
		return frameSink(func(ctx context.Context, s video.Spec, render ports.RenderFrame) error {
			if err := render(ctx, 0, make([]byte, s.Width*s.Height*4)); err != nil {
				return err
			}
			close(entered)
			<-ctx.Done()
			return ctx.Err()
		})
	}
	dest := filepath.Join(t.TempDir(), "out.mp4")
	e := &Exporter{Choose: func(string) (string, error) { return dest, nil }}
	defer e.Abort()
	if ok, err := e.BeginVideo("clip.mp4", video.Spec{Width: 128, Height: 128, Frames: 2, FPS: 30}, encoder); !ok || err != nil {
		t.Fatal(err)
	}
	data := base64.StdEncoding.EncodeToString(pngBytes(t, 128, color.NRGBA{A: 255}))
	if err := e.AppendVideo(0, 0, data); err != nil {
		t.Fatal(err)
	}
	result := make(chan error, 1)
	go func() { result <- e.CommitFrame(0) }()
	<-entered
	e.AbortVideo()
	if err := <-result; !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
}

func TestVideoFFmpeg(t *testing.T) {
	if os.Getenv("STUDIO_FFMPEG_TEST") != "1" {
		t.Skip("Local FFmpeg integration")
	}
	dir := t.TempDir()
	dest := filepath.Join(dir, "out.mp4")
	if err := os.WriteFile(dest, []byte("keep"), 0600); err != nil {
		t.Fatal(err)
	}
	e := &Exporter{Choose: func(string) (string, error) { return dest, nil }}
	defer e.Abort()
	colors := [][]byte{pngBytes(t, 128, color.NRGBA{R: 255, A: 255}), pngBytes(t, 128, color.NRGBA{B: 255, A: 255})}
	begin := func() {
		t.Helper()
		ok, err := e.BeginVideo("movie.mp4", video.Spec{Width: 128, Height: 128, FPS: 24, Frames: 2},
			func(path string) ports.VideoEncoder { return ffmpeg.Encoder{Destination: path} })
		if err != nil || !ok {
			t.Fatal(ok, err)
		}
	}
	check := func() {
		t.Helper()
		if b, err := os.ReadFile(dest); err != nil || string(b) != "keep" {
			t.Fatal("destination changed without finish", err)
		}
	}
	clean := func() {
		t.Helper()
		if entries, err := os.ReadDir(dir); err != nil || len(entries) != 1 {
			t.Fatal("partial output", entries, err)
		}
	}
	begin()
	feed(t, e, 0, colors[0])
	e.AbortVideo()
	check()
	clean()
	begin()
	if err := e.AppendVideo(0, 0, "YWJj"); err != nil {
		t.Fatal(err)
	}
	if err := e.CommitFrame(0); err == nil {
		t.Fatal("malformed data accepted")
	}
	check()
	clean()
	for _, cancel := range []bool{true, false} {
		begin()
		for i, c := range colors {
			feed(t, e, i, c)
		}
		check()
		if cancel {
			e.Abort() // shutdown after the final frame
			check()
		} else if err := e.FinishVideo(); err != nil {
			t.Fatal(err)
		}
		clean()
	}
	receipt, err := e.TakeVideoReceipt()
	if err != nil || receipt.Name != filepath.Base(dest) || receipt.Size <= 0 {
		t.Fatal(receipt, err)
	}
	if got, err := e.VideoDestination(receipt.ID, false); err != nil || got != dest {
		t.Fatal(got, err)
	}
	raw, err := exec.CommandContext(t.Context(), "ffmpeg", "-v", "error", "-threads", "1", "-filter_threads", "1", "-i", dest, "-vf", "scale=1:1", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1").Output()
	if err != nil || len(raw) != 6 || raw[0] < 230 || raw[2] > 20 || raw[3] > 20 || raw[5] < 230 {
		t.Fatal("frame sequence", err, raw)
	}
}

func TestAbortWhilePickingVideo(t *testing.T) {
	picking := make(chan struct{})
	resume := make(chan struct{})
	dir := t.TempDir()
	e := &Exporter{Choose: func(name string) (string, error) {
		close(picking)
		<-resume
		return filepath.Join(dir, name), nil
	}}
	result := make(chan bool)
	go func() {
		ok, err := e.BeginVideo("trial.mp4", video.Spec{Width: 128, Height: 128, Frames: 1, FPS: 24},
			func(path string) ports.VideoEncoder {
				t.Error("late picker started an export")
				return ffmpeg.Encoder{Destination: path}
			})
		result <- !ok && err == nil
	}()
	<-picking
	e.Abort()
	close(resume)
	if !<-result {
		t.Fatal("cancelled picker started an export")
	}
}
