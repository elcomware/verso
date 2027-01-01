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
	"strings"
	"time"
)

const maxConversionInput = 256 << 20
const maxConversionOutput = 512 << 20

// Conversion is independent of project rendering. Only local, explicitly picked
// regular files are supported, with fixed demuxers and encoders. No URLs.
var conversionFormats = map[string]string{
	".mp4": "mov", ".mov": "mov", ".m4a": "mov", ".mkv": "matroska", ".webm": "matroska",
	".wav": "wav", ".mp3": "mp3", ".flac": "flac", ".ogg": "ogg", ".opus": "ogg",
}

type localStreams struct {
	Audio, Video                           bool
	Duration, AudioDuration, VideoDuration float64
}
type ConversionReceipt struct {
	Name string `json:"name"`
	Size int64  `json:"size"`
}

func ConversionAvailable() bool {
	_, probe := exec.LookPath("ffprobe")
	return Available() && probe == nil
}

// Only expose targets whose required output encoders are actually present.
func ConversionTargets(ctx context.Context) []string {
	if !ConversionAvailable() {
		return nil
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	list, err := exec.CommandContext(ctx, "ffmpeg", "-hide_banner", "-encoders").Output()
	if err != nil {
		return nil
	}
	found := map[string]bool{}
	for _, line := range strings.Split(string(list), "\n") {
		f := strings.Fields(line)
		if len(f) >= 2 {
			found[f[1]] = true
		}
	}
	var targets []string
	if found["pcm_s16le"] {
		targets = append(targets, "wav")
	}
	if found["libmp3lame"] {
		targets = append(targets, "mp3")
	}
	if found["libx264"] && found["aac"] {
		targets = append(targets, "mp4")
	}
	if found["libvpx-vp9"] && found["libopus"] {
		targets = append(targets, "webm")
	}
	return targets
}

func localInput(path string, sizeLimit int64) ([]string, error) {
	format := conversionFormats[strings.ToLower(filepath.Ext(path))]
	st, err := os.Lstat(path)
	if format == "" || !filepath.IsAbs(path) || err != nil || !st.Mode().IsRegular() || st.Size() <= 0 || st.Size() > sizeLimit {
		return nil, errors.New("unsupported local media file or size")
	}
	args := []string{"-protocol_whitelist", "file", "-f", format}
	if format == "mov" {
		args = append(args, "-enable_drefs", "0")
	}
	return append(args, "-i", path), nil
}
func inspectLocal(ctx context.Context, path string) (localStreams, error) {
	return inspectSized(ctx, path, maxConversionInput, 1800)
}

func inspectSized(ctx context.Context, path string, sizeLimit int64, durationLimit float64) (localStreams, error) {
	var result localStreams
	args, err := localInput(path, sizeLimit)
	if err != nil {
		return result, err
	}
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	args = append([]string{"-v", "error"}, args...)
	args = append(args, "-show_entries", "format=duration:stream=codec_type,width,height,channels,duration:stream_tags=DURATION:stream_disposition=attached_pic", "-of", "json")
	raw, err := exec.CommandContext(ctx, "ffprobe", args...).Output()
	if err != nil {
		return result, errors.New("could not inspect local media")
	}
	var data struct {
		Format  struct{ Duration string }
		Streams []struct {
			CodecType               string `json:"codec_type"`
			Width, Height, Channels int
			Duration                string
			Tags                    struct{ Duration string }
			Disposition             struct {
				AttachedPic int `json:"attached_pic"`
			}
		}
	}
	if json.Unmarshal(raw, &data) != nil || len(data.Streams) > 32 {
		return result, errors.New("invalid media streams")
	}
	result.Duration, err = strconv.ParseFloat(data.Format.Duration, 64)
	if err != nil || !(result.Duration > 0 && result.Duration <= durationLimit) {
		return result, errors.New("media duration must be between zero and 30 minutes")
	}
	for _, s := range data.Streams {
		switch s.CodecType {
		case "video":
			if s.Disposition.AttachedPic != 0 {
				continue
			}
			if s.Width < 1 || s.Height < 1 || s.Width > 4096 || s.Height > 4096 || s.Width*s.Height > 4096*2160 {
				return result, errors.New("video exceeds supported resolution")
			}
			if !result.Video {
				result.VideoDuration = streamLength(s.Duration, s.Tags.Duration, result.Duration)
			}
			result.Video = true
		case "audio":
			if s.Channels < 1 || s.Channels > 8 {
				return result, errors.New("unsupported audio channel count")
			}
			if !result.Audio {
				result.AudioDuration = streamLength(s.Duration, s.Tags.Duration, result.Duration)
			}
			result.Audio = true
		}
	}
	return result, nil
}

func streamLength(duration, tag string, fallback float64) float64 {
	if n, err := strconv.ParseFloat(duration, 64); err == nil && n > 0 && n <= fallback+2 {
		return n
	}
	parts := strings.Split(tag, ":")
	if len(parts) == 3 {
		h, e1 := strconv.ParseFloat(parts[0], 64)
		m, e2 := strconv.ParseFloat(parts[1], 64)
		sec, e3 := strconv.ParseFloat(parts[2], 64)
		n := h*3600 + m*60 + sec
		if e1 == nil && e2 == nil && e3 == nil && n > 0 && n <= fallback+2 {
			return n
		}
	}
	return fallback
}
func sameLength(expected, actual float64) bool {
	// Allow normal codec priming/frame padding; reject material truncation.
	return expected > 0 && actual > 0 && math.Abs(expected-actual) <= math.Min(1.5, math.Max(.25, expected*.005))
}
func verifyConverted(source, output localStreams, isVideo bool) error {
	if output.Video != isVideo || output.Audio != source.Audio ||
		(isVideo && !sameLength(source.VideoDuration, output.VideoDuration)) ||
		(source.Audio && !sameLength(source.AudioDuration, output.AudioDuration)) {
		return errors.New("converted media is incomplete or has unexpected streams")
	}
	return nil
}

type compression struct{ x264, vp9, aac, opus, mp3 string }

func qualitySettings(target, quality string) (compression, error) {
	if target == "wav" && quality == "pcm" {
		return compression{}, nil
	}
	if target == "wav" {
		return compression{}, errors.New("WAV uses PCM; no compressed quality option")
	}
	switch quality {
	case "high":
		return compression{"17", "23", "256k", "192k", "0"}, nil
	case "balanced":
		return compression{"20", "30", "192k", "128k", "2"}, nil
	case "small":
		return compression{"28", "38", "96k", "80k", "5"}, nil
	default:
		return compression{}, errors.New("unsupported conversion quality")
	}
}

// ConvertLocal never overwrites either source or an existing destination. The
// output is staged privately in its chosen folder and published exclusively by
// a hard link only after a complete successful conversion.
func ConvertLocal(ctx context.Context, source, destination, target, quality string) (ConversionReceipt, error) {
	var out ConversionReceipt
	if err := ctx.Err(); err != nil {
		return out, err
	}
	if !filepath.IsAbs(destination) || !strings.EqualFold(filepath.Ext(destination), "."+target) {
		return out, errors.New("invalid conversion destination")
	}
	if _, err := os.Lstat(destination); !os.IsNotExist(err) {
		return out, errors.New("choose a new output filename")
	}
	switch target {
	case "wav", "mp3", "mp4", "webm":
	default:
		return out, errors.New("unsupported output format")
	}
	settings, err := qualitySettings(target, quality)
	if err != nil {
		return out, err
	}
	meta, err := inspectLocal(ctx, source)
	if err != nil {
		return out, err
	}
	isVideo := target == "mp4" || target == "webm"
	if (isVideo && !meta.Video) || (!isVideo && !meta.Audio) {
		return out, errors.New("source has no required audio or video stream")
	}
	args, err := localInput(source, maxConversionInput)
	if err != nil {
		return out, err
	}
	file, err := os.CreateTemp(filepath.Dir(destination), ".verso-convert-*."+target)
	if err != nil {
		return out, errors.New("cannot create output")
	}
	temp := file.Name()
	file.Close()
	defer os.Remove(temp)
	args = append([]string{"-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-filter_threads", "1"}, args...)
	args = append(args, "-map_metadata", "-1", "-map_chapters", "-1", "-sn", "-dn", "-threads", "2")
	if isVideo {
		// Uppercase V excludes album art; preserve source resolution apart from
		// padding odd dimensions to satisfy standard four-two-zero pixel formats.
		args = append(args, "-map", "0:V:0", "-map", "0:a:0?", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-pix_fmt", "yuv420p")
		if target == "mp4" {
			args = append(args, "-c:v", "libx264", "-crf", settings.x264, "-preset", "veryfast", "-c:a", "aac", "-b:a", settings.aac, "-movflags", "+faststart", "-f", "mp4")
		} else {
			args = append(args, "-c:v", "libvpx-vp9", "-crf", settings.vp9, "-b:v", "0", "-deadline", "good", "-cpu-used", "3", "-c:a", "libopus", "-b:a", settings.opus, "-f", "webm")
		}
		if meta.Audio {
			args = append(args, "-ac", "2")
		}
	} else {
		args = append(args, "-map", "0:a:0", "-vn")
		if target == "wav" {
			args = append(args, "-c:a", "pcm_s16le", "-f", "wav")
		} else {
			args = append(args, "-c:a", "libmp3lame", "-q:a", settings.mp3, "-ac", "2", "-f", "mp3")
		}
	}
	args = append(args, "-fs", strconv.Itoa(maxConversionOutput), temp)
	ctx, cancel := context.WithTimeout(ctx, 30*time.Minute)
	defer cancel()
	if err := exec.CommandContext(ctx, "ffmpeg", args...).Run(); err != nil {
		if ctx.Err() != nil {
			return out, ctx.Err()
		}
		return out, errors.New("local conversion failed; check source and installed codecs")
	}
	st, err := os.Stat(temp)
	if err != nil || st.Size() <= 0 || st.Size() >= maxConversionOutput-(1<<20) {
		return out, errors.New("conversion output is empty or exceeds supported size")
	}
	if err := ctx.Err(); err != nil {
		return out, err
	}
	converted, err := inspectSized(ctx, temp, maxConversionOutput, 1802)
	if err != nil {
		return out, err
	}
	if err = verifyConverted(meta, converted, isVideo); err != nil {
		return out, err
	}
	if err := ctx.Err(); err != nil {
		return out, err
	}
	if err := os.Link(temp, destination); err != nil {
		return out, errors.New("cannot safely save new output; choose a new filename and local folder")
	}
	return ConversionReceipt{Name: filepath.Base(destination), Size: st.Size()}, nil
}
