package native

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"image"
	"image/draw"
	"image/png"
	"path/filepath"
	"strings"
	"sync"

	"github.com/elcomware/social-studio/internal/application"
)

// Only the desktop host binds this stream. One in-flight PNG is reused across
// calls. The encoder owns its raw frame and cannot publish until FinishVideo.
type videoJob struct {
	mu                  sync.Mutex // serialise inbound chunks without blocking cancellation
	spec                application.VideoSpec
	next                int
	png                 []byte
	cancel              context.CancelFunc
	frame               chan []byte
	ready, finish, done chan struct{}
	err                 error // published by closing done
}

var errVideo = errors.New("invalid or incomplete desktop video frame")
var errNoVideo = errors.New("no desktop video export is running")

func (e *Exporter) BeginVideo(name string, spec application.VideoSpec, encoder func(string) application.VideoEncoder) (bool, error) {
	if e.Share != nil || encoder == nil || !spec.Valid() || !strings.EqualFold(filepath.Ext(name), ".mp4") {
		return false, errors.New("invalid desktop video export")
	}
	e.mu.Lock()
	if e.video != nil || e.temp != nil {
		e.mu.Unlock()
		return false, errors.New("another export is running")
	}
	// Reserve the exporter but do not hold its lock across a native picker.
	// An abort or shutdown during selection must not start FFmpeg later.
	ctx, cancel := context.WithCancel(context.Background())
	j := &videoJob{spec: spec, cancel: cancel, frame: make(chan []byte), ready: make(chan struct{}), finish: make(chan struct{})}
	j.mu.Lock()
	defer j.mu.Unlock()
	e.video = j
	e.mu.Unlock()

	target, err := e.destination(name)
	e.mu.Lock()
	if e.video != j {
		e.mu.Unlock()
		return false, nil
	}
	if err == nil && target != "" && !filepath.IsAbs(target) {
		err = errors.New("invalid desktop video destination")
	}
	if err != nil || target == "" {
		e.video = nil
		e.mu.Unlock()
		cancel()
		return false, err
	}
	j.done = make(chan struct{})
	e.mu.Unlock()
	go func() {
		j.err = encoder(target).Encode(ctx, spec, j.render)
		close(j.done)
	}()
	// Surface an unavailable encoder before asking the editor to paint.
	if err := j.awaitFrame(); err != nil {
		e.stopVideo(j)
		return false, err
	}
	return true, nil
}

func (j *videoJob) awaitFrame() error {
	select {
	case <-j.ready:
		return nil
	case <-j.done:
		if j.err != nil {
			return j.err
		}
		return errVideo
	}
}

func (j *videoJob) render(ctx context.Context, index int, rgba []byte) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	case j.ready <- struct{}{}:
	}
	select {
	case <-ctx.Done():
		return ctx.Err()
	case data := <-j.frame:
		if err := decodeFrame(data, j.spec, rgba); err != nil {
			return err
		}
	}
	if index+1 == j.spec.Frames {
		// Acknowledge the last validated frame but keep it in the borrowed
		// buffer until the editor explicitly authorises the final write.
		select {
		case <-ctx.Done():
			return ctx.Err()
		case j.ready <- struct{}{}:
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-j.finish:
		}
	}
	return nil
}

func decodeFrame(data []byte, s application.VideoSpec, rgba []byte) error {
	cfg, err := png.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width != s.Width || cfg.Height != s.Height || len(rgba) != s.Width*s.Height*4 {
		return errVideo
	}
	input := bytes.NewReader(data)
	img, err := png.Decode(input)
	if err != nil || input.Len() != 0 {
		return errVideo
	}
	if src, ok := img.(interface{ Opaque() bool }); !ok || !src.Opaque() {
		return errVideo
	}
	dst := &image.RGBA{Pix: rgba, Stride: s.Width * 4, Rect: img.Bounds()}
	draw.Draw(dst, dst.Bounds(), img, image.Point{}, draw.Src)
	return nil
}

// A failed frame ends the session. Never let a delayed cancellation, error
// or duplicate finish release a new export that has reused the picker.
func (e *Exporter) videoStep(op func(*videoJob) error) error {
	e.mu.Lock()
	j := e.video
	e.mu.Unlock()
	if j == nil {
		return errNoVideo
	}
	j.mu.Lock()
	defer j.mu.Unlock()
	if j.done == nil {
		return errNoVideo
	}
	select {
	case <-j.done:
		return errNoVideo
	default:
	}
	err := op(j)
	if err != nil {
		e.stopVideo(j)
	}
	return err
}

func (e *Exporter) AppendVideo(index, offset int, data string) error {
	return e.videoStep(func(j *videoJob) error {
		const chunk = 360 << 10
		if index != j.next || index >= j.spec.Frames || offset != len(j.png) || len(data) == 0 || len(data) > base64.StdEncoding.EncodedLen(chunk) || strings.ContainsAny(data, "\r\n") {
			return errVideo
		}
		raw, err := base64.StdEncoding.Strict().DecodeString(data)
		// Bound compressed frame storage to RGBA size plus PNG overhead.
		limit := j.spec.Width*j.spec.Height*4 + (256 << 10)
		if err != nil || len(raw) == 0 || len(raw) > chunk || len(raw) > limit-offset {
			return errVideo
		}
		j.png = append(j.png, raw...)
		return nil
	})
}

func (e *Exporter) CommitFrame(index int) error {
	return e.videoStep(func(j *videoJob) error {
		if index != j.next || index >= j.spec.Frames || len(j.png) == 0 {
			return errVideo
		}
		select {
		case <-j.done:
			return j.err
		case j.frame <- j.png:
		}
		if err := j.awaitFrame(); err != nil {
			return err
		}
		j.png = j.png[:0]
		j.next++
		return nil
	})
}

func (e *Exporter) FinishVideo() error {
	return e.videoStep(func(j *videoJob) error {
		if j.next != j.spec.Frames {
			return errVideo
		}
		close(j.finish)
		<-j.done
		e.stopVideo(j)
		return j.err
	})
}

func (e *Exporter) stopVideo(expected *videoJob) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.video != nil && (expected == nil || e.video == expected) {
		e.video.cancel()
		if e.video.done != nil {
			<-e.video.done
		}
		e.video = nil
	}
}

func (e *Exporter) AbortVideo() { e.stopVideo(nil) }
