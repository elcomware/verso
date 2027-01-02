package generation

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestFishFreeLicensedCatalogueAndInlineDirections(t *testing.T) {
	const modelID = "933563129e564b19a115bedd57b7406a"
	const token = "sk-fish-test-key-12345678901234567"
	var calls int
	var limited bool
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+token {
			t.Error("missing account key")
			w.WriteHeader(401)
			return
		}
		switch r.URL.Path {
		case "/apikey/self":
			json.NewEncoder(w).Encode(map[string]any{"key_type": "scoped", "effective_scopes": []string{"tts:write", "models:read"}, "spend_limit_usd": "0.01", "spend_limit_exceeded": false})
		case "/model":
			language := r.URL.Query().Get("language")
			if r.URL.Query().Get("licensed") != "true" || (language != "en" && language != "fr") {
				t.Error("unrestricted catalogue request")
			}
			valid := map[string]any{"_id": modelID, "title": "Narrator", "type": "tts", "state": "trained", "visibility": "public", "licensed": true, "dmca_taken_down": false, "languages": []string{language}, "tags": []string{"male"}}
			denied := map[string]any{"_id": "00000000000000000000000000000000", "title": "Unlicensed", "type": "tts", "state": "trained", "visibility": "public", "licensed": false, "dmca_taken_down": false, "languages": []string{language}}
			json.NewEncoder(w).Encode(map[string]any{"items": []any{valid, denied}})
		case "/v1/tts":
			calls++
			if r.Header.Get("model") != "s3-pro-free" {
				t.Error("paid or missing model")
			}
			var payload map[string]any
			json.NewDecoder(r.Body).Decode(&payload)
			for _, tag := range []string{"[sarcastically]", "[giggles]", "[whispers]"} {
				if !strings.Contains(payload["text"].(string), tag) {
					t.Errorf("missing native %s", tag)
				}
			}
			if payload["language"] != "fr" || payload["reference_id"] != modelID || payload["format"] != "pcm" || payload["sample_rate"] != float64(24000) {
				t.Errorf("unexpected request: %v", payload)
			}
			if limited {
				w.WriteHeader(429)
				return
			}
			w.Header().Set("Content-Type", "application/octet-stream")
			w.Write(make([]byte, 4800))
		default:
			t.Error("unexpected path " + r.URL.Path)
			w.WriteHeader(404)
		}
	}))
	defer server.Close()
	file := filepath.Join(t.TempDir(), "fish.key")
	f := newFish(server.URL, file)
	if err := f.connect(context.Background(), token); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(file)
	if err != nil || info.Mode().Perm() != 0600 {
		t.Fatal("key not private", err)
	}
	if len(f.engines()) != 2 {
		t.Fatalf("not restricted to bilingual licensed choices: %v", f.engines())
	}
	e, ok := f.engine("fish.fr." + modelID)
	if !ok || e.Gender != "male" || e.DirectionMode != "fish" {
		t.Fatal("invalid engine")
	}
	prompt := "[sarcastically] Très bien. [giggles] [whispers] Écoute."
	result, err := runEngine(context.Background(), e, prompt, pacing{})
	if err != nil {
		t.Fatal(err)
	}
	if _, rate, ok := samples(result.Data); !ok || rate != 24000 || calls != 1 {
		t.Fatalf("invalid PCM result or multiple calls: %v %d %d", ok, rate, calls)
	}
	if _, err = runEngine(context.Background(), e, "[unsupported cue] Hello", pacing{}); err == nil || calls != 1 {
		t.Fatal("unknown cue sent")
	}
	if _, err = runEngine(context.Background(), e, prompt, pacing{Speed: .9}); reason(err) != "voiceSpeed" || calls != 1 {
		t.Fatal("numeric speed submitted upstream", err, calls)
	}
	limited = true
	if _, err = runEngine(context.Background(), e, prompt, pacing{}); reason(err) != "fishQuota" || calls != 2 {
		t.Fatal("quota did not stop without retry", err, calls)
	}
	if err = f.disconnect(); err != nil {
		t.Fatal(err)
	}
	if len(f.engines()) != 0 {
		t.Fatal("disconnect retained choices")
	}
	if _, err = os.Stat(file); !os.IsNotExist(err) {
		t.Fatal("key retained")
	}
	if _, err = runEngine(context.Background(), e, prompt, pacing{}); err == nil || calls != 2 {
		t.Fatal("stale engine sent request after disconnect")
	}
}
func TestFishFreeRefusesUnscopedOrUncappedKey(t *testing.T) {
	for _, key := range []map[string]any{
		{"key_type": "classic", "effective_scopes": []string{"tts:write", "models:read"}, "spend_limit_usd": nil},
		{"key_type": "scoped", "effective_scopes": []string{"tts:write", "models:read"}, "spend_limit_usd": "50.00"},
		{"key_type": "scoped", "effective_scopes": []string{"tts:write"}, "spend_limit_usd": "0.01"},
	} {
		t.Run(key["key_type"].(string), func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Path != "/apikey/self" {
					t.Error("sent more than metadata")
				}
				json.NewEncoder(w).Encode(key)
			}))
			defer server.Close()
			file := filepath.Join(t.TempDir(), "fish.key")
			f := newFish(server.URL, file)
			if err := f.connect(context.Background(), "sk-fish-test-key-12345678901234567"); err == nil {
				t.Fatal("unrestricted key accepted")
			}
			if _, err := os.Stat(file); !os.IsNotExist(err) {
				t.Fatal("rejected key persisted")
			}
		})
	}
}

func TestFishRejectsNonAudioSuccess(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(strings.Repeat("{}", 250)))
	}))
	defer server.Close()
	f := newFish(server.URL, filepath.Join(t.TempDir(), "fish.key"))
	if _, err := f.call(context.Background(), "sk-fish-test-key-12345678901234567", "POST", "/v1/tts", []byte("{}"), 1<<20); err == nil {
		t.Fatal("JSON success falsely accepted as PCM")
	}
}
