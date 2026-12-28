//go:build !android && !ios

package native

import (
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"image/color"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"github.com/elcomware/verso/internal/adapters/ffmpeg"
	"github.com/elcomware/verso/internal/domain/video"
	"github.com/elcomware/verso/internal/ports"
)

// Exercise the real AAC encoder and native ordering contract. Short,
// independent test pulses in each channel identify timing and gain.
func TestVideoAAC(t *testing.T) {
	if os.Getenv("STUDIO_FFMPEG_TEST") != "1" {
		t.Skip("Local FFmpeg integration")
	}
	dir := t.TempDir()
	t.Setenv("TMPDIR", dir)
	t.Setenv("TEMP", dir)
	t.Setenv("TMP", dir)
	target := filepath.Join(dir, "clip.mp4")
	if err := os.WriteFile(target, []byte("keep"), 0600); err != nil {
		t.Fatal(err)
	}
	e := &Exporter{Choose: func(string) (string, error) { return target, nil }}
	defer e.Abort()
	spec := video.Spec{Width: 128, Height: 128, FPS: 30, Frames: 60}
	encoder := func(path string) ports.VideoEncoder { return ffmpeg.Encoder{Destination: path} }
	begin := func() {
		t.Helper()
		if ok, err := e.BeginVideoWithAudio("clip.mp4", spec, 2, encoder); !ok || err != nil {
			t.Fatal(ok, err)
		}
	}
	clean := func(cancelled bool) {
		t.Helper()
		if entries, err := os.ReadDir(dir); err != nil || len(entries) != 1 || entries[0].Name() != "clip.mp4" {
			t.Fatal("partial audio or video retained", entries, err)
		}
		if data, err := os.ReadFile(target); err != nil || cancelled && string(data) != "keep" {
			t.Fatal("original replaced before commit", err)
		}
	}
	for _, count := range []int{-1, 0, 3} {
		if ok, err := e.BeginVideoWithAudio("clip.mp4", spec, count, encoder); ok || err == nil {
			t.Fatal("invalid channel count accepted", count)
		}
	}
	for _, invalid := range []func() error{
		func() error { return e.AppendVideoAudio(4, "AAAAAA==") },
		func() error { return e.AppendVideoAudio(0, "AAAA") },
		func() error { return e.AppendVideoAudio(0, "bad*") },
		func() error { return e.AppendVideo(0, 0, "AAAA") },
		func() error { return e.FinishVideo() },
	} {
		begin()
		if err := invalid(); !errors.Is(err, errVideo) {
			t.Fatal("invalid audio sequence", err)
		}
		clean(true)
	}
	const rate = video.PCMSampleRate
	pcm := make([]byte, rate*2*4)
	for i := rate / 4; i < 3*rate/4; i++ {
		pulse := int16(9000 * math.Sin(2*math.Pi*1000*float64(i)/rate))
		binary.LittleEndian.PutUint16(pcm[4*i:], uint16(pulse))
		binary.LittleEndian.PutUint16(pcm[4*(i+rate)+2:], uint16(pulse/2))
	}
	appendBlock := func(offset int) {
		t.Helper()
		b := pcm[offset : offset+rate*2]
		if err := e.AppendVideoAudio(offset, base64.StdEncoding.EncodeToString(b)); err != nil {
			t.Fatal(err)
		}
	}
	begin()
	appendBlock(0)
	if !errors.Is(e.AppendVideoAudio(0, "AAAAAA=="), errVideo) {
		t.Fatal("duplicate audio accepted")
	}
	clean(true)
	begin()
	appendBlock(0)
	e.AbortVideo()
	clean(true)
	image := pngBytes(t, 128, color.NRGBA{G: 192, A: 255})
	for _, cancel := range []bool{true, false} {
		begin()
		for offset := 0; offset < len(pcm); offset += rate * 2 {
			appendBlock(offset)
		}
		for i := 0; i < spec.Frames; i++ {
			if cancel && i == spec.Frames/2 {
				e.AbortVideo()
				break
			}
			feed(t, e, i, image)
		}
		if !cancel {
			if err := e.FinishVideo(); err != nil {
				t.Fatal(err)
			}
		}
		clean(cancel)
	}
	probe, err := exec.CommandContext(t.Context(), "ffprobe", "-v", "error", "-show_streams", "-of", "json", target).Output()
	var metadata struct {
		Streams []struct {
			Codec    string `json:"codec_name"`
			Channels int
			Rate     string `json:"sample_rate"`
			Duration string
		}
	}
	if err != nil || json.Unmarshal(probe, &metadata) != nil || len(metadata.Streams) != 2 {
		t.Fatal("missing streams", err)
	}
	picture, audio := metadata.Streams[0], metadata.Streams[1]
	if picture.Codec != "h264" || picture.Duration != "2.000000" || audio.Codec != "aac" || audio.Channels != 2 || audio.Rate != "48000" {
		t.Fatal(metadata)
	}
	decoded, err := exec.CommandContext(t.Context(), "ffmpeg", "-v", "error", "-i", target, "-vn", "-f", "s16le", "-").Output()
	if err != nil || len(decoded) < len(pcm) {
		t.Fatal("truncated audio", err)
	}
	for ch := 0; ch < 2; ch++ {
		start := rate/4 + ch*rate
		peak, onset := 0, -1
		for i := 0; i < 2*rate; i++ {
			sample := int(math.Abs(float64(int16(binary.LittleEndian.Uint16(decoded[i*4+2*ch:])))))
			if sample > 1000 && onset < 0 {
				onset = i
			}
			if i < start-rate/100 || i > start+rate/2+rate/100 {
				if sample > 100 {
					t.Fatalf("channel %d leaked at sample %d", ch, i)
				}
			} else {
				peak = max(peak, sample)
			}
		}
		expected := 9000 / (ch + 1)
		if onset < start-rate/100 || onset > start+rate/100 || peak < expected*8/10 || peak > expected*12/10 {
			t.Fatalf("channel %d onset %d versus %d, peak %d versus %d", ch, onset, start, peak, expected)
		}
		t.Logf("48 kHz AAC channel %d onset offset %d samples, peak %d", ch+1, onset-start, peak)
	}
}
