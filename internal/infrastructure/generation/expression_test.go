package generation

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestExpressionCuesDoNotBecomeSpokenWordsForPlainVoice(t *testing.T) {
	called := false
	e := engine{descriptor: descriptor{Kind: "voice", Provider: "Kokoro"}, speak: func(context.Context, line) (result, error) { called = true; return result{}, nil }}
	_, err := runEngine(context.Background(), e, "The dragon was gentle. [sarcastically] Not scary. [giggles] [whispers] Listen.", pacing{})
	if !errors.Is(err, refusal("expression")) || called {
		t.Fatalf("unsupported cue should refuse before speech, got %v called=%v", err, called)
	}
}
func TestChatterboxExpressionAliasesNormalizeWithoutChangingSpokenWords(t *testing.T) {
	text := "The dragon was gentle. [sarcastically] Not scary. [giggles] [whispers] Listen. [pause 0.5s] [Zephyros=Ze-fi-ros]"
	normalized, err := prepareExpression(text, true)
	want := "The dragon was gentle. [sarcastic] Not scary. [chuckle] [whispering] Listen. [pause 0.5s] [Zephyros=Ze-fi-ros]"
	if err != nil || normalized != want {
		t.Fatalf("got %q %v", normalized, err)
	}
	if _, err := prepareExpression("Plain text [pause 1s] [name=Name]", false); err != nil {
		t.Fatal(err)
	}
}

func TestChatterboxConfigurationRejectsUnverifiedFilesBeforeExecution(t *testing.T) {
	temp := t.TempDir()
	executable := filepath.Join(temp, "engine")
	model := filepath.Join(temp, "voice.gguf")
	if err := os.WriteFile(executable, []byte("not executable"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(model, []byte("unverified model"), 0600); err != nil {
		t.Fatal(err)
	}
	raw, _ := json.Marshal([]engine{{descriptor: descriptor{ID: "chatterbox_test", Kind: "voice", Provider: "Chatterbox Nano", Model: "test", Licence: "MIT", Format: "WAV"}, LocalOnly: true, Program: executable, VoiceFile: model, ProgramSHA: fmt.Sprintf("%x", sha256.Sum256([]byte("not executable")))}})
	config := filepath.Join(temp, "engines.json")
	if err := os.WriteFile(config, raw, 0600); err != nil {
		t.Fatal(err)
	}
	if got := load(config); len(got) != 0 {
		t.Fatal("unverified model accepted")
	}
	if !verifiedLocalFile(executable, fmt.Sprintf("%x", sha256.Sum256([]byte("not executable"))), 1024) {
		t.Fatal("verified file failed")
	}
	if verifiedLocalFile(executable, strings.Repeat("0", 64), 1024) {
		t.Fatal("wrong engine hash accepted")
	}
}

func TestExpressionMarkersSurvivePronunciationRules(t *testing.T) {
	got := pronounce("[whispering] Whispering winds.", []saying{{Word: "whispering", As: "whis-per-ing"}})
	if got != "[whispering] whis-per-ing winds." {
		t.Fatalf("direction token was rewritten: %q", got)
	}
	if _, err := prepareExpression("[sad] The words remain mine.", true); !errors.Is(err, refusal("expression")) {
		t.Fatalf("unsupported emotion should stop, got %v", err)
	}
}

func TestChatterboxRefusesUnsupportedRateAndOverlongPassage(t *testing.T) {
	voice := configuredChatterbox(engine{})
	if _, err := voice(context.Background(), line{Text: "hello", Speed: 0.9}); !errors.Is(err, refusal("voiceSpeed")) {
		t.Fatalf("unexpected rate result %v", err)
	}
	if _, err := voice(context.Background(), line{Text: strings.Repeat("a", 421), Speed: 1}); !errors.Is(err, refusal("expressionLength")) {
		t.Fatalf("unexpected length result %v", err)
	}
}

func TestSyntheticChatterboxReferenceRequiresBoundedVerifiedMonoWAV(t *testing.T) {
	file := filepath.Join(t.TempDir(), "reference.wav")
	data := wave(make([]byte, 24000*2*4), 24000)
	if err := os.WriteFile(file, data, 0600); err != nil {
		t.Fatal(err)
	}
	hash := fmt.Sprintf("%x", sha256.Sum256(data))
	if !verifiedSyntheticReference(file, hash) {
		t.Fatal("valid pinned synthetic clip refused")
	}
	if verifiedSyntheticReference(file, strings.Repeat("0", 64)) {
		t.Fatal("wrong digest accepted")
	}
	if err := os.WriteFile(file, wave(make([]byte, 24000*2), 24000), 0600); err != nil {
		t.Fatal(err)
	}
	short, _ := os.ReadFile(file)
	if verifiedSyntheticReference(file, fmt.Sprintf("%x", sha256.Sum256(short))) {
		t.Fatal("one-second reference accepted")
	}
}
