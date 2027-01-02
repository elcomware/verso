package generation

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const geminiModel = "gemini-3.8-flash-tts"
const geminiEligibilityPolicy = "adult-professional-unpaid-eligible-v1"

type geminiConnection struct {
	Key    string `json:"key"`
	Policy string `json:"policy"`
}

const geminiLicence = "Google Gemini API: adult professional eligible-region preview only. Free quota subject to limits; account billing applies. No sensitive/personal/confidential text on unpaid services."

type gemini struct {
	base, file string
	enabled    bool
	client     *http.Client
	mu         sync.Mutex
	key        string
}

var deviceGemini = sync.OnceValue(func() *gemini {
	file := ""
	if dir := deviceVoices().dir; dir != "" {
		file = filepath.Join(dir, "gemini.key")
	}
	// Explicit operator deployment policy. Never infer eligibility from a UI locale,
	// user-supplied key, client IP, or a browser-only checkbox.
	return newGemini("https://generativelanguage.googleapis.com", file, os.Getenv("STUDIO_GEMINI_ACCESS") == "adult-professional-unpaid-eligible")
})

func newGemini(base, file string, enabled bool) *gemini {
	g := &gemini{base: base, file: file, enabled: enabled, client: &http.Client{Timeout: 3 * time.Minute, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
	if !enabled {
		return g
	}
	if info, err := os.Lstat(file); err == nil && info.Mode().IsRegular() && info.Mode().Perm()&0077 == 0 {
		if raw, err := readFile(file, 512); err == nil {
			var saved geminiConnection
			if json.Unmarshal(raw, &saved) == nil && saved.Policy == geminiEligibilityPolicy && keyShape.MatchString(saved.Key) {
				g.key = saved.Key
			}
		}
	}
	return g
}
func (g *gemini) getKey() string { g.mu.Lock(); defer g.mu.Unlock(); return g.key }
func (g *gemini) call(ctx context.Context, key, method, path string, body []byte, limit int64) ([]byte, error) {
	if !g.enabled {
		return nil, refusal("geminiEligibility")
	}
	if key == "" {
		return nil, refusal("geminiKey")
	}
	req, err := http.NewRequestWithContext(ctx, method, g.base+path, bytes.NewReader(body))
	if err != nil {
		return nil, invalid
	}
	req.Header.Set("x-goog-api-key", key)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := g.client.Do(req)
	if err != nil {
		return nil, refusal("geminiOffline")
	}
	defer res.Body.Close()
	if res.StatusCode == 200 {
		return bounded(res.Body, limit)
	}
	switch res.StatusCode {
	case 401, 403:
		return nil, refusal("geminiKey")
	case 429:
		return nil, refusal("geminiQuota")
	case 402:
		return nil, refusal("geminiPlan")
	}
	return nil, invalid
}
func (g *gemini) connect(ctx context.Context, key string, eligible bool) error {
	if !g.enabled || !eligible {
		return refusal("geminiEligibility")
	}
	if !keyShape.MatchString(key) || g.file == "" {
		return refusal("geminiKey")
	}
	// Validate metadata access, not a billed generation. No script is sent.
	raw, err := g.call(ctx, key, "GET", "/v1beta/models/"+geminiModel, nil, 1<<20)
	if err != nil {
		return err
	}
	var model struct{ Name string }
	if json.Unmarshal(raw, &model) != nil || model.Name != "models/"+geminiModel {
		return invalid
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	if err = os.MkdirAll(filepath.Dir(g.file), 0700); err != nil {
		return invalid
	}
	f, err := os.CreateTemp(filepath.Dir(g.file), ".gemini-key-")
	if err != nil {
		return invalid
	}
	name := f.Name()
	defer os.Remove(name)
	stored, err := json.Marshal(geminiConnection{Key: key, Policy: geminiEligibilityPolicy})
	if err != nil {
		f.Close()
		return invalid
	}
	if _, err = f.Write(append(stored, '\n')); err != nil {
		f.Close()
		return invalid
	}
	if err = f.Close(); err != nil {
		return invalid
	}
	if err = os.Rename(name, g.file); err != nil {
		return invalid
	}
	g.key = key
	return nil
}
func (g *gemini) disconnect() error {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.file != "" {
		if err := os.Remove(g.file); err != nil && !os.IsNotExist(err) {
			return err
		}
	}
	g.key = ""
	return nil
}

var geminiVoices = []struct{ Name, Description, Gender string }{
	{"Gacrux", "Mature", "female"}, {"Charon", "Informative", "male"}, {"Kore", "Firm", "female"}, {"Orus", "Firm", "male"}, {"Iapetus", "Clear", "male"}, {"Erinome", "Clear", "female"}, {"Despina", "Smooth", "female"}, {"Algieba", "Smooth", "male"},
}

func (g *gemini) engines() []engine {
	if g.getKey() == "" {
		return nil
	}
	out := []engine{}
	for _, language := range []string{"en", "fr"} {
		for _, voice := range geminiVoices {
			id := "gemini." + language + "." + voice.Name
			e, _ := g.engine(id)
			out = append(out, e)
		}
	}
	return out
}
func (g *gemini) engine(id string) (engine, bool) {
	bits := strings.Split(id, ".")
	if len(bits) != 3 || bits[0] != "gemini" || (bits[1] != "en" && bits[1] != "fr") || g.getKey() == "" {
		return engine{}, false
	}
	for _, v := range geminiVoices {
		if v.Name == bits[2] {
			language := "English"
			if bits[1] == "fr" {
				language = "French"
			}
			return engine{descriptor: descriptor{ID: id, Kind: "voice", Provider: "Gemini", Model: v.Name + " · " + v.Description + " · " + language, Licence: geminiLicence, Format: "WAV", Language: bits[1], Expression: true, DirectionMode: "gemini", Gender: v.Gender}, speak: func(ctx context.Context, l line) (result, error) { return g.speak(ctx, v.Name, l) }}, true
		}
	}
	return engine{}, false
}
func (g *gemini) speak(ctx context.Context, voice string, l line) (result, error) {
	if l.Speed != 1 {
		return result{}, refusal("voiceSpeed")
	}
	turns, err := speechTurns(l.Text, "gemini")
	if err != nil {
		return result{}, err
	}
	content := make([]map[string]any, 0, len(turns))
	for _, turn := range turns {
		part := map[string]any{"type": "text", "text": turn.Text}
		if turn.Style != "" {
			part["annotations"] = []map[string]string{{"type": "speech_metadata", "style": turn.Style}}
		}
		content = append(content, part)
	}
	payload := map[string]any{"model": geminiModel, "store": false, "input": []map[string]any{{"type": "user_input", "content": content}}, "response_format": map[string]any{"type": "audio", "mime_type": "audio/wav", "sample_rate": 24000}, "generation_config": map[string]any{"speech_config": []map[string]string{{"voice": voice}}}}
	raw, err := json.Marshal(payload)
	if err != nil {
		return result{}, invalid
	}
	raw, err = g.call(ctx, g.getKey(), "POST", "/v1beta/interactions", raw, maxBytes*2)
	if err != nil {
		return result{}, err
	}
	var answer struct {
		Status string
		Steps  []struct {
			Type    string
			Content []struct {
				Type string
				Mime string `json:"mime_type"`
				Data []byte
			}
		}
	}
	if json.Unmarshal(raw, &answer) != nil || answer.Status != "completed" {
		return result{}, invalid
	}
	var wav []byte
	for _, step := range answer.Steps {
		if step.Type == "model_output" {
			for _, item := range step.Content {
				if item.Type == "audio" && item.Mime == "audio/wav" {
					wav = item.Data
				}
			}
		}
	}
	if len(wav) > maxBytes {
		return result{}, refusal("long")
	}
	pcm, rate, ok := samples(wav)
	if !ok || len(pcm) == 0 || rate != 24000 {
		return result{}, invalid
	}
	return validate("voice", wav)
}
func (g *gemini) mount(mux *http.ServeMux) {
	mux.HandleFunc("GET "+prefix+"gemini", func(w http.ResponseWriter, r *http.Request) {
		options := []descriptor{}
		for _, e := range g.engines() {
			options = append(options, e.descriptor)
		}
		reply(w, 200, map[string]any{"available": g.enabled, "connected": g.getKey() != "", "engines": options})
	})
	mux.HandleFunc("POST "+prefix+"gemini/connect", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Key      string
			Eligible bool
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil {
			reply(w, 400, nil)
			return
		}
		if !g.enabled || !req.Eligible {
			reply(w, 422, map[string]string{"problem": "geminiEligibility"})
			return
		}
		if err := g.connect(r.Context(), strings.TrimSpace(req.Key), req.Eligible); err != nil {
			reply(w, 422, map[string]string{"problem": reason(err)})
			return
		}
		reply(w, 204, nil)
	})
	mux.HandleFunc("POST "+prefix+"gemini/disconnect", func(w http.ResponseWriter, r *http.Request) {
		if err := g.disconnect(); err != nil {
			reply(w, 500, nil)
			return
		}
		reply(w, 204, nil)
	})
}
