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

	"github.com/elcomware/verso/internal/domain/video"
	"github.com/elcomware/verso/internal/ports"
)

// Only the desktop host binds this stream. One in-flight PNG is reused across
// calls. The encoder owns its raw frame and cannot publish until FinishVideo.
type videoJob struct {
	target              string
	mu                  sync.Mutex // serialise inbound chunks without blocking cancellation
	spec                video.Spec
	next, audioOffset   int
	png                 []byte
	cancel              context.CancelFunc
	payload             chan []byte
	ready, finish, done chan struct{}
	err                 error // published by closing done
}

var errVideo = errors.New("invalid or incomplete desktop video frame")
var errNoVideo = errors.New("no desktop video export is running")

func (e *Exporter) BeginVideo(name string, spec video.Spec, encoder func(string) ports.VideoEncoder) (bool, error) {
	return e.beginVideo(name, spec, 0, encoder)
}

func (e *Exporter) BeginVideoWithAudio(name string, spec video.Spec, channels int, encoder func(string) ports.VideoEncoder) (bool, error) {
	if channels == 0 {
		return false, errVideo
	}
	return e.beginVideo(name, spec, channels, encoder)
}

func (e *Exporter) beginVideo(name string, spec video.Spec, channels int, encoder func(string) ports.VideoEncoder) (bool, error) {
	if spec.AudioChannels != 0 {
		return false, errVideo
	}
	spec.AudioChannels = channels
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
	j := &videoJob{cancel: cancel, payload: make(chan []byte), ready: make(chan struct{}), finish: make(chan struct{})}
	var audio ports.ReadPCM
	if channels != 0 {
		audio = j.read
	}
	j.spec = spec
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
	j.target = target
	j.done = make(chan struct{})
	e.mu.Unlock()
	go func() {
		j.err = encoder(target).Encode(ctx, spec, j.render, audio)
		close(j.done)
	}()
	// The encoder must request the first audio block or frame before returning.
	if err := j.awaitReady(); err != nil {
		e.stopVideo(j)
		return false, err
	}
	return true, nil
}

func (j *videoJob) awaitReady() error {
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

// PCM blocks precede the first frame. The shared rendezvous acknowledges
// consumption of each block before another crossing of the native bridge.
func (j *videoJob) read(ctx context.Context) ([]byte, error) {
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case j.ready <- struct{}{}:
	}
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case data := <-j.payload:
		return data, nil
	}
}

func (j *videoJob) send(data []byte) error {
	select {
	case <-j.done:
		return j.err
	case j.payload <- data:
		return j.awaitReady()
	}
}

func (j *videoJob) render(ctx context.Context, index int, rgba []byte) error {
	data, err := j.read(ctx)
	if err != nil {
		return err
	}
	if err := decodeFrame(data, j.spec, rgba); err != nil {
		return err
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

func decodeFrame(data []byte, s video.Spec, rgba []byte) error {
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

func videoChunk(data string, remaining int) ([]byte, error) {
	const chunk = 360 << 10
	if len(data) == 0 || len(data) > base64.StdEncoding.EncodedLen(chunk) || strings.ContainsAny(data, "\r\n") {
		return nil, errVideo
	}
	raw, err := base64.StdEncoding.Strict().DecodeString(data)
	if err != nil || len(raw) == 0 || len(raw) > chunk || len(raw) > remaining {
		return nil, errVideo
	}
	return raw, nil
}

func (e *Exporter) AppendVideoAudio(offset int, data string) error {
	return e.videoStep(func(j *videoJob) error {
		if j.spec.AudioChannels == 0 || offset != j.audioOffset {
			return errVideo
		}
		raw, err := videoChunk(data, j.spec.PCMBytes()-offset)
		if err != nil || len(raw)%(2*j.spec.AudioChannels) != 0 {
			return errVideo
		}
		if err := j.send(raw); err != nil {
			return err
		}
		j.audioOffset += len(raw)
		return nil
	})
}

func (e *Exporter) AppendVideo(index, offset int, data string) error {
	return e.videoStep(func(j *videoJob) error {
		if j.audioOffset != j.spec.PCMBytes() || index != j.next || index >= j.spec.Frames || offset != len(j.png) {
			return errVideo
		}
		// Bound compressed frame storage to RGBA size plus PNG overhead.
		limit := j.spec.Width*j.spec.Height*4 + (256 << 10)
		raw, err := videoChunk(data, limit-offset)
		if err != nil {
			return err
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
		if err := j.send(j.png); err != nil {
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
		e.mu.Lock()
		if j.err == nil && e.video == j {
			e.rememberVideo(j.target)
		}
		e.mu.Unlock()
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
