package generation

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

// Premium online voices, billed by ElevenLabs to the person's own account.
// The key stays in a private file on this device. It is never sent to the
// editor, a project, an export, a log or Verso's servers.
type onlineVoice struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	preview     string
}
type elevenlabs struct {
	base   string
	file   string
	client *http.Client
	mu     sync.Mutex
	key    string
	list   []onlineVoice
	loaded time.Time
}

const elevenModel = "eleven_multilingual_v2"
const elevenLicence = "Free plan: personal use, credit elevenlabs.io · Paid plan: commercial use"

var keyShape = regexp.MustCompile(`^[A-Za-z0-9_-]{20,200}$`)

// A reason the editor can explain. Never carries the provider's own text.
type refusal string

func (r refusal) Error() string { return string(r) }

var deviceOnline = sync.OnceValue(func() *elevenlabs {
	file := ""
	if dir := deviceVoices().dir; dir != "" {
		file = filepath.Join(dir, "elevenlabs.key")
	}
	return newElevenlabs("https://api.elevenlabs.io", file)
})

func newElevenlabs(base, file string) *elevenlabs {
	e := &elevenlabs{base: base, file: file, client: &http.Client{
		Timeout: 3 * time.Minute,
		// A redirect could carry the key to another address.
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}
	if file != "" {
		if raw, err := readFile(file, 400); err == nil && keyShape.Match(bytes.TrimSpace(raw)) {
			e.key = string(bytes.TrimSpace(raw))
		}
	}
	return e
}

func (e *elevenlabs) call(ctx context.Context, key, method, path string, body []byte, limit int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, method, e.base+path, bytes.NewReader(body))
	if err != nil {
		return nil, invalid
	}
	req.Header.Set("xi-api-key", key)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := e.client.Do(req)
	if err != nil {
		return nil, refusal("offline")
	}
	defer res.Body.Close()
	if res.StatusCode == 200 {
		return bounded(res.Body, limit)
	}
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 8192))
	switch {
	case bytes.Contains(raw, []byte("quota_exceeded")):
		return nil, refusal("credits")
	case res.StatusCode == 402:
		return nil, refusal("plan")
	case res.StatusCode == 401, res.StatusCode == 403:
		return nil, refusal("key")
	case res.StatusCode == 429:
		return nil, refusal("busy")
	}
	return nil, invalid
}

func (e *elevenlabs) load(ctx context.Context, key string) ([]onlineVoice, error) {
	raw, err := e.call(ctx, key, "GET", "/v2/voices?page_size=100", nil, 4<<20)
	if err != nil {
		return nil, err
	}
	var page struct {
		Voices []struct {
			ID      string            `json:"voice_id"`
			Name    string            `json:"name"`
			Labels  map[string]string `json:"labels"`
			Preview string            `json:"preview_url"`
		}
	}
	if json.Unmarshal(raw, &page) != nil {
		return nil, invalid
	}
	list := []onlineVoice{}
	for _, v := range page.Voices {
		if !safeName.MatchString(v.ID) || v.Name == "" {
			continue
		}
		about := []string{}
		for _, k := range []string{"language", "accent", "gender"} {
			if v.Labels[k] != "" {
				about = append(about, v.Labels[k])
			}
		}
		list = append(list, onlineVoice{v.ID, short(v.Name, 80), short(strings.Join(about, " · "), 80), v.Preview})
	}
	return list, nil
}
func short(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

func (e *elevenlabs) voices(ctx context.Context) ([]onlineVoice, error) {
	e.mu.Lock()
	key, list, fresh := e.key, e.list, time.Since(e.loaded) < 15*time.Minute
	e.mu.Unlock()
	if key == "" {
		return nil, refusal("key")
	}
	if fresh {
		return list, nil
	}
	list, err := e.load(ctx, key)
	if err != nil {
		return nil, err
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.key == key {
		e.list, e.loaded = list, time.Now()
	}
	return list, nil
}

func (e *elevenlabs) connect(ctx context.Context, key string) error {
	if !keyShape.MatchString(key) {
		return refusal("key")
	}
	list, err := e.load(ctx, key)
	if err != nil {
		return err
	}
	if e.file == "" {
		return invalid
	}
	if err = os.MkdirAll(filepath.Dir(e.file), 0700); err != nil {
		return err
	}
	// Replace rather than rewrite, so the file is private from its creation.
	_ = os.Remove(e.file)
	if err = os.WriteFile(e.file, []byte(key+"\n"), 0600); err != nil {
		return err
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	e.key, e.list, e.loaded = key, list, time.Now()
	return nil
}
func (e *elevenlabs) disconnect() error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if err := os.Remove(e.file); err != nil && !os.IsNotExist(err) {
		return err
	}
	e.key, e.list, e.loaded = "", nil, time.Time{}
	return nil
}
func (e *elevenlabs) connected() bool {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.key != ""
}

// Resolve only a voice from the account's own list.
func (e *elevenlabs) engine(id string) (engine, bool) {
	voice, ok := strings.CutPrefix(id, "elevenlabs.")
	if !ok || !safeName.MatchString(voice) || !e.connected() {
		return engine{}, false
	}
	return engine{descriptor: descriptor{ID: id, Kind: "voice", Provider: "ElevenLabs", Licence: elevenLicence, Format: "MP3"},
		speak: func(ctx context.Context, l line) (result, error) {
			list, err := e.voices(ctx)
			if err != nil {
				return result{}, err
			}
			for _, v := range list {
				if v.ID == voice {
					return e.speak(ctx, voice, l)
				}
			}
			return result{}, invalid
		}}, true
}
func (e *elevenlabs) speak(ctx context.Context, voice string, l line) (result, error) {
	e.mu.Lock()
	key := e.key
	e.mu.Unlock()
	request := map[string]any{"text": l.Text, "model_id": elevenModel}
	if l.Speed != 1 {
		request["voice_settings"] = map[string]float64{"speed": l.Speed}
	}
	// Parts of a paused script are joined here, so ask for plain samples and
	// give the neighbouring text to keep the intonation continuous.
	format := "mp3_44100_128"
	if l.Joined {
		format = "pcm_24000"
		request["previous_text"], request["next_text"] = l.Before, l.After
	}
	body, err := json.Marshal(request)
	if err != nil {
		return result{}, invalid
	}
	raw, err := e.call(ctx, key, "POST", "/v1/text-to-speech/"+url.PathEscape(voice)+"?output_format="+format, body, maxBytes)
	if err != nil {
		return result{}, err
	}
	if format == "pcm_24000" {
		raw = wave(raw[:len(raw)&^1], 24000)
	}
	return validate("voice", raw)
}

func reason(err error) string {
	if r, ok := err.(refusal); ok {
		return string(r)
	}
	return "failed"
}
func (e *elevenlabs) mount(mux *http.ServeMux) {
	mux.HandleFunc("GET "+prefix+"online", func(w http.ResponseWriter, r *http.Request) {
		if !e.connected() {
			reply(w, 200, map[string]any{"connected": false, "voices": []onlineVoice{}})
			return
		}
		list, err := e.voices(r.Context())
		if err != nil {
			reply(w, 200, map[string]any{"connected": true, "voices": []onlineVoice{}, "problem": reason(err)})
			return
		}
		reply(w, 200, map[string]any{"connected": true, "voices": list, "licence": elevenLicence})
	})
	mux.HandleFunc("GET "+prefix+"online/{voice}/sample", func(w http.ResponseWriter, r *http.Request) {
		list, _ := e.voices(r.Context())
		for _, v := range list {
			if v.ID == r.PathValue("voice") && v.preview != "" {
				// The preview is a public file. It is requested without the key.
				sendSample(w, r, e.client, v.preview)
				return
			}
		}
		reply(w, 404, nil)
	})
	mux.HandleFunc("POST "+prefix+"online/connect", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Key string `json:"key"`
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil {
			reply(w, 400, nil)
			return
		}
		if err := e.connect(r.Context(), strings.TrimSpace(req.Key)); err != nil {
			reply(w, 422, map[string]string{"problem": reason(err)})
			return
		}
		reply(w, 204, nil)
	})
	mux.HandleFunc("POST "+prefix+"online/disconnect", func(w http.ResponseWriter, r *http.Request) {
		if e.disconnect() != nil {
			reply(w, 500, nil)
			return
		}
		reply(w, 204, nil)
	})
}
