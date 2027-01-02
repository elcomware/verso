package generation

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"
)

// A reviewed operator-configured preview, not an automatic binary installer.
// The public community GGUF is pinned to its exact verified bytes. The
// operator's explicitly configured local CPU CLI has its own required digest.
const chatterboxProvider = "Chatterbox Nano"
const chatterboxSHA = "cb320915e43cf318a052392ed742504169886a3bcbf2b4871c0679aca73aee31"
const chatterboxSize = 616250532

var regexpSHA = regexp.MustCompile(`^[0-9a-f]{64}$`)

func verifiedLocalFile(name, expected string, limit int64) bool {
	if !filepath.IsAbs(name) || !regexpSHA.MatchString(expected) {
		return false
	}
	before, err := os.Lstat(name)
	if err != nil || !before.Mode().IsRegular() || before.Size() <= 0 || before.Size() > limit {
		return false
	}
	f, err := os.Open(name)
	if err != nil {
		return false
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !os.SameFile(before, info) {
		return false
	}
	hash := sha256.New()
	n, err := io.Copy(hash, io.LimitReader(f, limit+1))
	return err == nil && n == before.Size() && hex.EncodeToString(hash.Sum(nil)) == expected
}

// References are only reviewed synthetic voice presets configured by the
// private host operator. No user-facing arbitrary voice-cloning endpoint.
func verifiedSyntheticReference(path, expected string) bool {
	if !verifiedLocalFile(path, expected, 2<<20) {
		return false
	}
	b, err := readFile(path, 2<<20)
	if err != nil {
		return false
	}
	hash := sha256.Sum256(b)
	if hex.EncodeToString(hash[:]) != expected {
		return false
	}
	pcm, rate, ok := samples(b)
	return ok && rate == 24000 && len(pcm) >= rate*2*3 && len(pcm) <= rate*2*15
}
func verifiedChatterbox(e engine) bool {
	if runtime.GOOS != "linux" || runtime.GOARCH != "amd64" || e.Kind != "voice" || e.Language != "en" || e.Format != "WAV" ||
		!strings.HasSuffix(e.VoiceFile, ".gguf") || !verifiedLocalFile(e.Program, e.ProgramSHA, 128<<20) {
		return false
	}
	if e.SyntheticReference != "" || e.SyntheticReferenceSHA != "" {
		if !verifiedSyntheticReference(e.SyntheticReference, e.SyntheticReferenceSHA) {
			return false
		}
	}
	info, err := os.Lstat(e.VoiceFile)
	return err == nil && info.Size() == chatterboxSize && verifiedLocalFile(e.VoiceFile, chatterboxSHA, chatterboxSize)
}

func configuredChatterbox(e engine) sayer {
	return func(ctx context.Context, l line) (result, error) {
		// This preview uses the original model's natural timing; do not claim
		// arbitrary rate control or risk silent truncation of long passages.
		if l.Speed != 1 {
			return result{}, refusal("voiceSpeed")
		}
		if len([]rune(l.Text)) > 420 {
			return result{}, refusal("expressionLength")
		}
		if !verifiedChatterbox(e) {
			return result{}, invalid
		}
		dir, err := os.MkdirTemp("", "verso-expression-")
		if err != nil {
			return result{}, invalid
		}
		defer os.RemoveAll(dir)
		file := filepath.Join(dir, "voice.wav")
		args := []string{"--task", "tts", "--family", "chatterbox_turbo", "--model", e.VoiceFile, "--backend", "cpu", "--threads", strconv.Itoa(max(1, min(6, runtime.NumCPU()-1))), "--seed", "42", "--temperature", "0.6", "--top-p", "0.9", "--max-tokens", "1000", "--out", file, "--text", " " + l.Text}
		if e.SyntheticReference != "" {
			args = append(args, "--voice-ref", e.SyntheticReference)
		}
		command := exec.CommandContext(ctx, e.Program, args...)
		command.Dir = dir
		// No user credentials, exact selected local executable and local file.
		command.Env = []string{"HOME=" + dir, "PATH=/usr/bin:/bin", "LANG=C.UTF-8"}
		command.WaitDelay = 2 * time.Second
		quiet(command)
		if command.Run() != nil {
			return result{}, invalid
		}
		raw, err := readFile(file, maxBytes)
		if err != nil {
			return result{}, invalid
		}
		return validate("voice", raw)
	}
}
