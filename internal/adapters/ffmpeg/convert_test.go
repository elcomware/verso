package ffmpeg

import (
	"bytes"
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func TestConvertLocalFormats(t *testing.T) {
	if !ConversionAvailable() {
		t.Skip("local FFmpeg and FFprobe required")
	}
	dir := t.TempDir()
	source := filepath.Join(dir, "source.mp4")
	if out, err := exec.Command("ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=160x120:rate=12", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100", "-t", "4", "-c:v", "libx264", "-threads", "1", "-c:a", "aac", source).CombinedOutput(); err != nil {
		t.Fatalf("fixture: %v %s", err, out)
	}
	original, _ := os.ReadFile(source)
	for _, target := range []string{"wav", "mp3", "webm"} {
		dest := filepath.Join(dir, "converted."+target)
		if _, err := ConvertLocal(context.Background(), source, dest, target, map[string]string{"wav": "pcm", "mp3": "high", "webm": "small"}[target]); err != nil {
			t.Fatalf("%s: %v", target, err)
		}
		if stat, err := os.Stat(dest); err != nil || stat.Size() == 0 {
			t.Fatalf("empty output %s: %v", target, err)
		}
		meta, err := inspectLocal(context.Background(), dest)
		if err != nil || !meta.Audio || meta.Video != (target == "webm") || meta.Duration < 3.8 || meta.Duration > 4.3 {
			t.Fatalf("%s output streams: %+v %v", target, meta, err)
		}
	}
	if _, err := ConvertLocal(context.Background(), filepath.Join(dir, "converted.wav"), filepath.Join(dir, "audio.mp3"), "mp3", "balanced"); err != nil {
		t.Fatal(err)
	}
	if _, err := ConvertLocal(context.Background(), filepath.Join(dir, "audio.mp3"), filepath.Join(dir, "audio.wav"), "wav", "pcm"); err != nil {
		t.Fatal(err)
	}
	if _, err := ConvertLocal(context.Background(), filepath.Join(dir, "converted.webm"), filepath.Join(dir, "video.mp4"), "mp4", "high"); err != nil {
		t.Fatal(err)
	}
	if _, err := ConvertLocal(context.Background(), source, source, "mp4", "high"); err == nil {
		t.Fatal("source overwrite allowed")
	}
	if _, err := ConvertLocal(context.Background(), source, filepath.Join(dir, "converted.wav"), "wav", "pcm"); err == nil {
		t.Fatal("overwrite allowed")
	}
	if _, err := ConvertLocal(context.Background(), filepath.Join(dir, "converted.wav"), filepath.Join(dir, "fake.mp4"), "mp4", "high"); err == nil {
		t.Fatal("audio-only source became fake video")
	}
	if _, err := ConvertLocal(context.Background(), source, filepath.Join(dir, "bad.exe"), "exe", "balanced"); err == nil {
		t.Fatal("arbitrary target allowed")
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := ConvertLocal(ctx, source, filepath.Join(dir, "cancel.wav"), "wav", "pcm"); err == nil {
		t.Fatal("cancelled conversion succeeded")
	}
	if _, err := os.Stat(filepath.Join(dir, "cancel.wav")); !os.IsNotExist(err) {
		t.Fatal("cancel left output")
	}
	after, _ := os.ReadFile(source)
	if !bytes.Equal(original, after) {
		t.Fatal("source changed")
	}
}

func TestConversionCompletenessAndQuality(t *testing.T) {
	source := localStreams{Audio: true, Video: true, AudioDuration: 30, VideoDuration: 30}
	if verifyConverted(source, localStreams{Audio: true, Video: true, AudioDuration: 30, VideoDuration: 7}, true) == nil {
		t.Fatal("truncated video accepted")
	}
	if verifyConverted(source, localStreams{Audio: true, Video: true, AudioDuration: 7, VideoDuration: 30}, true) == nil {
		t.Fatal("truncated audio accepted")
	}
	if verifyConverted(source, localStreams{Audio: true, AudioDuration: 30.09}, false) != nil {
		t.Fatal("valid audio extraction rejected")
	}
	a, _ := qualitySettings("mp4", "high")
	b, _ := qualitySettings("mp4", "small")
	if a == b {
		t.Fatal("equal quality")
	}
	if _, err := qualitySettings("wav", "high"); err == nil {
		t.Fatal("WAV fake quality")
	}
}
