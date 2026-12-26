package ffmpeg

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"syscall"
	"testing"
	"time"

	"github.com/elcomware/social-studio/internal/application"
)

// Run in its own test process. Read Linux process high-water marks after the
// single encoder exits, before either verification tool starts.
func TestDesktopProbe(t *testing.T) {
	if os.Getenv("STUDIO_FFMPEG_TEST") != "1" {
		t.Skip("opt-in local FFmpeg measurement")
	}
	const width, height, count, fps = 1080, 1920, 150, 30
	spec := application.VideoSpec{Width: width, Height: height, Frames: count, FPS: fps}
	filename := filepath.Join(t.TempDir(), "portrait.mp4")
	var encoder application.VideoEncoder = Encoder{Destination: filename}
	peak := func(who int) int64 {
		var usage syscall.Rusage
		if err := syscall.Getrusage(who, &usage); err != nil {
			t.Fatal(err)
		}
		return usage.Maxrss
	}
	if peak(syscall.RUSAGE_CHILDREN) != 0 {
		t.Fatal("run TestDesktopProbe in its own test process for isolated RSS")
	}
	ctx, stop := context.WithTimeout(t.Context(), 90*time.Second)
	defer stop()
	start := time.Now()
	if err := encoder.Encode(ctx, spec, testFrame); err != nil {
		t.Fatal(err)
	}
	elapsed := time.Since(start)
	caller, child := peak(syscall.RUSAGE_SELF), peak(syscall.RUSAGE_CHILDREN)
	if child <= 0 || caller <= 0 {
		t.Fatal("missing memory measurements")
	}
	st, err := os.Stat(filename)
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("encode+sync=%s, %.2f fps, Go max RSS=%d KiB, FFmpeg max RSS=%d KiB, bytes=%d", elapsed, count/elapsed.Seconds(), caller, child, st.Size())

	command := func(tool string, args ...string) []byte {
		out, err := exec.CommandContext(ctx, tool, args...).Output()
		if err != nil {
			t.Fatalf("%s: %v", tool, err)
		}
		return out
	}
	var probe struct {
		Streams []struct {
			Codec         string `json:"codec_name"`
			Rate          string `json:"avg_frame_rate"`
			Duration      string
			Width, Height int
		}
		Frames []struct {
			Time string `json:"best_effort_timestamp_time"`
		}
	}
	meta := command("ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height,avg_frame_rate,duration:frame=best_effort_timestamp_time", "-of", "json", filename)
	if err := json.Unmarshal(meta, &probe); err != nil {
		t.Fatal(err)
	}
	if len(probe.Streams) != 1 || len(probe.Frames) != count {
		t.Fatalf("streams=%d frames=%d", len(probe.Streams), len(probe.Frames))
	}
	v := probe.Streams[0]
	if v.Codec != "h264" || v.Width != width || v.Height != height || v.Rate != "30/1" || v.Duration != "5.000000" {
		t.Fatalf("unexpected output %+v", v)
	}
	// Decode all markers. Counting timestamps alone could miss reordered or
	// duplicated content. Passthrough prevents the decoder filling gaps.
	raw := command("ffmpeg", "-v", "error", "-threads", "1", "-i", filename, "-vf", "scale=135:240", "-fps_mode", "passthrough", "-pix_fmt", "gray", "-f", "rawvideo", "pipe:1")
	const size = 135 * 240
	if len(raw) != count*size {
		t.Fatalf("decoded %d bytes", len(raw))
	}
	for i, frame := range probe.Frames {
		pts, err := strconv.ParseFloat(frame.Time, 64)
		if err != nil || math.Abs(pts-float64(i)/fps) > 1e-6 {
			t.Fatalf("frame %d timestamp %s", i, frame.Time)
		}
		value := 0
		for bit := 0; bit < 8; bit++ {
			if raw[i*size+6*135+6+12*bit] > 128 {
				value |= 1 << bit
			}
		}
		if value != i {
			t.Fatalf("frame %d carries marker %d", i, value)
		}
	}
	t.Logf("%dx%d %s at %s fps, %s seconds, %d markers and PTS verified, zero drops and duplicates", v.Width, v.Height, v.Codec, v.Rate, v.Duration, count)

	// Reuse the target. A cancelled overwrite must leave the verified file intact.
	before, err := os.ReadFile(filename)
	if err != nil {
		t.Fatal(err)
	}
	ch, cancel := context.WithCancel(ctx)
	defer cancel()
	var cancelled time.Time
	calls := 0
	err = encoder.Encode(ch, spec, func(ctx context.Context, i int, rgba []byte) error {
		calls++
		if i == 8 {
			cancelled = time.Now()
			cancel()
			return nil
		}
		return testFrame(ctx, i, rgba)
	})
	delay := time.Since(cancelled)
	if !errors.Is(err, context.Canceled) || calls != 9 || delay > 5*time.Second {
		t.Fatalf("cancellation %v after %d callbacks in %s", err, calls, delay)
	}
	after, err := os.ReadFile(filename)
	if err != nil || string(before) != string(after) {
		t.Fatal("cancel changed existing MP4")
	}
	entries, err := os.ReadDir(filepath.Dir(filename))
	if err != nil || len(entries) != 1 {
		t.Fatal("cancel left a partial output")
	}
	t.Logf("cancel after 8 writes returned in %s, preserved prior MP4, no partial file", delay)
}

// Opaque synthetic gradient, moving stripe and eight high-contrast bits.
func testFrame(ctx context.Context, index int, rgba []byte) error {
	const w = 1080
	for y := 0; y < 1920; y++ {
		if err := ctx.Err(); err != nil {
			return err
		}
		for x := 0; x < w; x++ {
			at := (y*w + x) * 4
			r, g, b := byte(x/5), byte(y/8), byte(120)
			if y < 96 && x < 8*96 {
				v := byte(255 * ((index >> (x / 96)) & 1))
				r, g, b = v, v, v
			} else if x >= index*6 && x < index*6+80 {
				r, g, b = 245, 235, 215
			}
			rgba[at], rgba[at+1], rgba[at+2], rgba[at+3] = r, g, b, 255
		}
	}
	return nil
}
