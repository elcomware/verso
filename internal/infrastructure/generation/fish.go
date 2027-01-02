package generation

import (
	"bytes"
	"context"
	"encoding/json"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
)

const fishModel = "s3-pro-free"
const fishLicence = "Fish Audio S3 Pro free audition: testing, prototyping and development only; fair-use limits, no enterprise privacy guarantee. Never changes to a paid model."

var fishID = regexp.MustCompile("^[a-f0-9]{32}$")
var fishCent = regexp.MustCompile("^(?:0\\.0+|0\\.010*)$")

type fish struct {
	base, file string
	client     *http.Client
	mu         sync.Mutex
	key        string
	choices    []descriptor
	updated    time.Time
}

var deviceFish = sync.OnceValue(func() *fish {
	file := ""
	if dir := deviceVoices().dir; dir != "" {
		file = filepath.Join(dir, "fish.key")
	}
	return newFish("https://api.fish.audio", file)
})

func newFish(base, file string) *fish {
	f := &fish{base: base, file: file, client: &http.Client{Timeout: 3 * time.Minute, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
	if info, err := os.Lstat(file); err == nil && info.Mode().IsRegular() && info.Mode().Perm()&0077 == 0 {
		if raw, err := readFile(file, 400); err == nil && keyShape.Match(bytes.TrimSpace(raw)) {
			f.key = string(bytes.TrimSpace(raw))
		}
	}
	return f
}
func (f *fish) call(ctx context.Context, key, method, path string, body []byte, limit int64) ([]byte, error) {
	if key == "" {
		return nil, refusal("fishKey")
	}
	req, err := http.NewRequestWithContext(ctx, method, f.base+path, bytes.NewReader(body))
	if err != nil {
		return nil, invalid
	}
	req.Header.Set("Authorization", "Bearer "+key)
	if method == "POST" {
		// Never omit, derive, retry or replace this model header: Fish defaults
		// to its paid model if an unknown or missing model is supplied.
		if path != "/v1/tts" {
			return nil, invalid
		}
		req.Header.Set("model", fishModel)
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := f.client.Do(req)
	if err != nil {
		return nil, refusal("fishOffline")
	}
	defer res.Body.Close()
	switch res.StatusCode {
	case 200:
		if method == "POST" {
			typ, _, err := mime.ParseMediaType(res.Header.Get("Content-Type"))
			if err != nil || (typ != "application/octet-stream" && typ != "audio/pcm" && typ != "audio/x-pcm" && typ != "audio/raw") {
				return nil, invalid
			}
		}
		return bounded(res.Body, limit)
	case 401, 403:
		return nil, refusal("fishKey")
	case 402:
		return nil, refusal("fishPlan")
	case 429:
		return nil, refusal("fishQuota")
	}
	return nil, invalid
}
func (f *fish) catalogue(ctx context.Context, key string) ([]descriptor, error) {
	raw, err := f.call(ctx, key, "GET", "/apikey/self", nil, 1<<20)
	if err != nil {
		return nil, err
	}
	var info struct {
		KeyType  string   `json:"key_type"`
		Scopes   []string `json:"effective_scopes"`
		Limit    string   `json:"spend_limit_usd"`
		Exceeded bool     `json:"spend_limit_exceeded"`
	}
	if json.Unmarshal(raw, &info) != nil || info.KeyType != "scoped" || !slices.Contains(info.Scopes, "tts:write") || !slices.Contains(info.Scopes, "models:read") || len(info.Scopes) != 2 || !fishCent.MatchString(info.Limit) || info.Exceeded {
		return nil, refusal("fishScope")
	}
	out := []descriptor{}
	seen := map[string]bool{}
	for _, lang := range []string{"en", "fr"} {
		raw, err = f.call(ctx, key, "GET", "/model?language="+lang+"&licensed=true&sort_by=score&page_size=20", nil, 2<<20)
		if err != nil {
			return nil, err
		}
		var page struct {
			Items []struct {
				ID                             string `json:"_id"`
				Type, Title, State, Visibility string
				Licensed                       bool
				TakenDown                      *bool `json:"dmca_taken_down"`
				Languages, Tags                []string
			}
		}
		if json.Unmarshal(raw, &page) != nil || len(page.Items) > 20 {
			return nil, invalid
		}
		for _, v := range page.Items {
			if !fishID.MatchString(v.ID) || v.Type != "tts" || v.State != "trained" || v.Visibility != "public" || !v.Licensed || v.TakenDown == nil || *v.TakenDown || !slices.Contains(v.Languages, lang) || strings.TrimSpace(v.Title) == "" || len([]rune(v.Title)) > 100 {
				continue
			}
			id := "fish." + lang + "." + v.ID
			if seen[id] {
				continue
			}
			seen[id] = true
			gender := ""
			male, female := slices.Contains(v.Tags, "male"), slices.Contains(v.Tags, "female")
			if male && !female {
				gender = "male"
			} else if female && !male {
				gender = "female"
			}
			out = append(out, descriptor{ID: id, Kind: "voice", Provider: "Fish Audio", Model: strings.TrimSpace(v.Title), Licence: fishLicence, Format: "WAV", Language: lang, Gender: gender, Expression: true, DirectionMode: "fish"})
		}
	}
	return out, nil
}
func (f *fish) connect(ctx context.Context, key string) error {
	if !keyShape.MatchString(key) || f.file == "" {
		return refusal("fishKey")
	}
	choices, err := f.catalogue(ctx, key)
	if err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if err = os.MkdirAll(filepath.Dir(f.file), 0700); err != nil {
		return invalid
	}
	tmp, err := os.CreateTemp(filepath.Dir(f.file), ".fish-key-")
	if err != nil {
		return invalid
	}
	name := tmp.Name()
	defer os.Remove(name)
	if _, err = tmp.WriteString(key + "\n"); err != nil {
		tmp.Close()
		return invalid
	}
	if err = tmp.Close(); err != nil {
		return invalid
	}
	if err = os.Rename(name, f.file); err != nil {
		return invalid
	}
	f.key = key
	f.choices = choices
	f.updated = time.Now()
	return nil
}
func (f *fish) refresh(ctx context.Context) error {
	f.mu.Lock()
	key := f.key
	f.mu.Unlock()
	choices, err := f.catalogue(ctx, key)
	f.mu.Lock()
	defer f.mu.Unlock()
	if key != f.key {
		return refusal("fishKey")
	}
	if err != nil {
		f.choices = nil
		f.updated = time.Time{}
		return err
	}
	f.choices = choices
	f.updated = time.Now()
	return nil
}
func (f *fish) disconnect() error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.file != "" {
		if err := os.Remove(f.file); err != nil && !os.IsNotExist(err) {
			return err
		}
	}
	f.key = ""
	f.choices = nil
	f.updated = time.Time{}
	return nil
}
func (f *fish) state() (bool, []descriptor) {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := []descriptor{}
	if f.key != "" && time.Since(f.updated) < 30*time.Minute {
		out = append(out, f.choices...)
	}
	return f.key != "", out
}
func (f *fish) engines() []engine {
	_, choices := f.state()
	out := make([]engine, 0, len(choices))
	for _, d := range choices {
		e, _ := f.engine(d.ID)
		if e.ID != "" {
			out = append(out, e)
		}
	}
	return out
}
func (f *fish) engine(id string) (engine, bool) {
	_, choices := f.state()
	for _, d := range choices {
		if d.ID == id {
			return engine{descriptor: d, speak: func(ctx context.Context, l line) (result, error) { return f.speak(ctx, id, l) }}, true
		}
	}
	return engine{}, false
}
func (f *fish) speak(ctx context.Context, id string, l line) (result, error) {
	if l.Speed != 1 {
		return result{}, refusal("voiceSpeed")
	}
	if _, err := speechTurns(l.Text, "fish"); err != nil {
		return result{}, err
	}
	f.mu.Lock()
	key := f.key
	var d descriptor
	if key != "" && time.Since(f.updated) < 30*time.Minute {
		for _, v := range f.choices {
			if v.ID == id {
				d = v
				break
			}
		}
	}
	f.mu.Unlock()
	if d.ID == "" {
		return result{}, refusal("fishRefresh")
	}
	payload, err := json.Marshal(map[string]any{"text": l.Text, "reference_id": strings.TrimPrefix(d.ID, "fish."+d.Language+"."), "format": "pcm", "sample_rate": 24000, "language": d.Language})
	if err != nil {
		return result{}, invalid
	}
	raw, err := f.call(ctx, key, "POST", "/v1/tts", payload, maxBytes-44)
	if err != nil {
		return result{}, err
	}
	if len(raw) < 480 || len(raw)%2 != 0 {
		return result{}, invalid
	}
	return validate("voice", wave(raw, 24000))
}
func (f *fish) mount(mux *http.ServeMux) {
	mux.HandleFunc("GET "+prefix+"fish", func(w http.ResponseWriter, r *http.Request) {
		connected, choices := f.state()
		reply(w, 200, map[string]any{"connected": connected, "engines": choices})
	})
	mux.HandleFunc("POST "+prefix+"fish/connect", func(w http.ResponseWriter, r *http.Request) {
		var req struct{ Key string }
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil {
			reply(w, 400, nil)
			return
		}
		if err := f.connect(r.Context(), strings.TrimSpace(req.Key)); err != nil {
			reply(w, 422, map[string]string{"problem": reason(err)})
			return
		}
		reply(w, 204, nil)
	})
	mux.HandleFunc("POST "+prefix+"fish/refresh", func(w http.ResponseWriter, r *http.Request) {
		if err := f.refresh(r.Context()); err != nil {
			reply(w, 422, map[string]string{"problem": reason(err)})
			return
		}
		reply(w, 204, nil)
	})
	mux.HandleFunc("POST "+prefix+"fish/disconnect", func(w http.ResponseWriter, r *http.Request) {
		if err := f.disconnect(); err != nil {
			reply(w, 500, nil)
			return
		}
		reply(w, 204, nil)
	})
}
