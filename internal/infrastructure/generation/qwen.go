package generation

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

const qwenProvider = "Qwen3 TTS"
const qwenSHA = "e2ac7876efd8eb6407dd9e152999782167eea3b9e0362deb6f4c965c43f108f5"
const qwenSize = 1710423328

func qwenGender(speaker string) string {
	switch speaker {
	case "Serena", "Vivian", "Ono_Anna", "Sohee":
		return "female"
	case "Ryan", "Aiden", "Uncle_Fu", "Dylan", "Eric":
		return "male"
	}
	return ""
}

func verifiedQwen(e engine) bool {
	if runtime.GOOS != "linux" || runtime.GOARCH != "amd64" || e.Kind != "voice" || (e.Language != "en" && e.Language != "fr") || e.Format != "WAV" ||
		!strings.HasSuffix(e.VoiceFile, ".gguf") || !verifiedLocalFile(e.Program, e.ProgramSHA, 128<<20) {
		return false
	}
	switch e.Speaker {
	case "Ryan", "Aiden", "Serena", "Vivian", "Uncle_Fu", "Dylan", "Eric", "Ono_Anna", "Sohee":
	default:
		return false
	}
	st, err := os.Lstat(e.VoiceFile)
	return err == nil && st.Size() == qwenSize && verifiedLocalFile(e.VoiceFile, qwenSHA, qwenSize)
}
func configuredQwen(e engine) sayer {
	return func(ctx context.Context, l line) (result, error) {
		if l.Speed != 1 {
			return result{}, refusal("voiceSpeed")
		}
		turns, err := speechTurns(l.Text, "qwen")
		if err != nil {
			return result{}, err
		}
		if !verifiedQwen(e) {
			return result{}, invalid
		}
		dir, err := os.MkdirTemp("", "verso-qwen-")
		if err != nil {
			return result{}, invalid
		}
		defer os.RemoveAll(dir)
		language := "English"
		if e.Language == "fr" {
			language = "French"
		}
		var sound []byte
		rate := 0
		for i, turn := range turns {
			if len([]rune(turn.Text)) > 420 {
				return result{}, refusal("expressionLength")
			}
			path := filepath.Join(dir, "voice-"+strconv.Itoa(i)+".wav")
			args := []string{"--task", "tts", "--family", "qwen3_tts", "--model", e.VoiceFile, "--backend", "cpu", "--threads", strconv.Itoa(max(1, min(5, runtime.NumCPU()-1))), "--seed", "42", "--speaker", e.Speaker, "--language", language, "--text", " " + turn.Text, "--out", path}
			if turn.Style != "" {
				args = append(args, "--instruct", turn.Style)
			}
			command := exec.CommandContext(ctx, e.Program, args...)
			command.Dir = dir
			command.Env = []string{"HOME=" + dir, "PATH=/usr/bin:/bin", "LANG=C.UTF-8"}
			command.WaitDelay = 2 * time.Second
			quiet(command)
			if command.Run() != nil {
				return result{}, invalid
			}
			b, err := readFile(path, maxBytes)
			if err != nil {
				return result{}, invalid
			}
			pcm, hz, ok := samples(b)
			if !ok || len(pcm) == 0 || (rate != 0 && hz != rate) {
				return result{}, invalid
			}
			rate = hz
			if len(sound)+len(pcm)+44 > maxBytes {
				return result{}, refusal("long")
			}
			// Preserve the model's natural boundaries rather than strip soft speech.
			sound = append(sound, pcm...)
		}
		return validate("voice", wave(sound, rate))
	}
}
