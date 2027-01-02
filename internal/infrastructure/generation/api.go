// Package generation exposes only user-installed, local engines. Workflow
// definitions and executable paths are private host configuration. They are
// never accepted from an editor, a project, or an imported pack.
package generation

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

const prefix = "/api/media/generation/"
const maxBytes = 16 << 20

var invalid = errors.New("local generation unavailable")
var safeName = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,60}$`)

type descriptor struct {
	ID            string `json:"id"`
	Kind          string `json:"kind"`
	Provider      string `json:"provider"`
	Model         string `json:"model"`
	Licence       string `json:"licence"`
	Format        string `json:"format"`
	Language      string `json:"language,omitempty"`
	Expression    bool   `json:"expression,omitempty"`
	DirectionMode string `json:"directionMode,omitempty"`
	Gender        string `json:"gender,omitempty"`
}
type engine struct {
	descriptor
	LocalOnly             bool            `json:"localOnly"`
	Port                  int             `json:"port,omitempty"`
	Workflow              json.RawMessage `json:"workflow,omitempty"`
	Output                string          `json:"output,omitempty"`
	VoiceFile             string          `json:"voiceFile,omitempty"`
	Program               string          `json:"program,omitempty"`
	ProgramSHA            string          `json:"programSHA256,omitempty"`
	Speaker               string          `json:"speaker,omitempty"`
	SyntheticReference    string          `json:"syntheticReference,omitempty"`
	SyntheticReferenceSHA string          `json:"syntheticReferenceSHA256,omitempty"`
	// Set for voices Verso manages itself. It cannot come from a configuration.
	speak sayer
}
type result struct {
	Data  []byte `json:"data,omitempty"`
	Type  string `json:"type,omitempty"`
	State string `json:"state"`
	// Why a request was refused: key, credits, plan, busy, offline, pause, speed or long.
	Problem string `json:"problem,omitempty"`
}
type job struct {
	id     string
	cancel context.CancelFunc
	answer result
}
type runner func(context.Context, engine, string, pacing) (result, error)
type service struct {
	mu      sync.Mutex
	current *job
	run     runner
}

func readFile(name string, limit int64) ([]byte, error) {
	if !filepath.IsAbs(name) {
		return nil, invalid
	}
	f, err := os.Open(name)
	if err != nil {
		return nil, invalid
	}
	defer f.Close()
	s, err := f.Stat()
	if err != nil || !s.Mode().IsRegular() || s.Size() > limit {
		return nil, invalid
	}
	return bounded(f, limit)
}
func bounded(r io.Reader, limit int64) ([]byte, error) {
	b, err := io.ReadAll(io.LimitReader(r, limit+1))
	if err != nil || int64(len(b)) > limit || len(b) == 0 {
		return nil, invalid
	}
	return b, nil
}
func load(path string) []engine {
	raw, err := readFile(path, 1<<20)
	var configs []engine
	if err != nil || json.Unmarshal(raw, &configs) != nil || len(configs) > 24 {
		return nil
	}
	seen := map[string]bool{}
	for i, e := range configs {
		configs[i].Expression = false
		configs[i].DirectionMode = ""
		configs[i].Gender = ""
		if !e.LocalOnly || !safeName.MatchString(e.ID) || seen[e.ID] || strings.TrimSpace(e.Model) == "" || len(e.Model) > 120 || strings.TrimSpace(e.Licence) == "" || len(e.Licence) > 240 || len(e.Format) > 80 {
			return nil
		}
		seen[e.ID] = true
		switch e.Provider {
		case "Piper":
			if e.Kind != "voice" || !filepath.IsAbs(e.Program) || !filepath.IsAbs(e.VoiceFile) || !strings.HasSuffix(e.VoiceFile, ".onnx") {
				return nil
			}
			for _, name := range []string{e.Program, e.VoiceFile, e.VoiceFile + ".json"} {
				info, err := os.Stat(name)
				if err != nil || !info.Mode().IsRegular() {
					return nil
				}
			}
		case chatterboxProvider:
			if !verifiedChatterbox(e) {
				return nil
			}
			configs[i].Expression = true
			configs[i].DirectionMode = "chatterbox"
			if e.SyntheticReference != "" && (e.Gender == "male" || e.Gender == "female") {
				configs[i].Gender = e.Gender
			}
		case qwenProvider:
			if !verifiedQwen(e) {
				return nil
			}
			configs[i].Expression = true
			configs[i].DirectionMode = "qwen"
			configs[i].Gender = qwenGender(e.Speaker)
		case "ComfyUI":
			if e.Port < 1024 || e.Port > 65535 || !safeName.MatchString(e.Output) {
				return nil
			}
			if _, err := graph(e, "test"); err != nil {
				return nil
			}
		default:
			return nil
		}
	}
	return configs
}
func Mount(mux *http.ServeMux) {
	path := os.Getenv("STUDIO_LOCAL_ENGINES")
	installed, online, gemini, fish := deviceVoices(), deviceOnline(), deviceGemini(), deviceFish()
	installed.mount(mux)
	online.mount(mux)
	gemini.mount(mux)
	fish.mount(mux)
	mountWith(mux, load(path), path != "", runEngine, func() []engine { return append(append(installed.engines(), gemini.engines()...), fish.engines()...) }, online.engine)
}
func reply(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}
func mount(mux *http.ServeMux, engines []engine, configured bool, run runner) {
	mountWith(mux, engines, configured, run, func() []engine { return nil }, func(string) (engine, bool) { return engine{}, false })
}

// Configured engines are fixed at start. Voices installed from the editor and
// the online account can change while Verso runs, so look them up each time.
func mountWith(mux *http.ServeMux, engines []engine, configured bool, run runner, installed func() []engine, online func(string) (engine, bool)) {
	host := &service{run: run}
	mux.HandleFunc("GET "+prefix+"directions", func(w http.ResponseWriter, r *http.Request) { reply(w, 200, directionOptions()) })
	mux.HandleFunc("GET "+prefix+"engines", func(w http.ResponseWriter, r *http.Request) {
		items := make([]descriptor, 0, len(engines))
		for _, e := range append(installed(), engines...) {
			items = append(items, e.descriptor)
		}
		reply(w, 200, map[string]any{"engines": items, "configurationError": configured && len(engines) == 0})
	})
	mux.HandleFunc("POST "+prefix+"render", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Engine  string `json:"engine"`
			Prompt  string `json:"prompt"`
			Confirm bool   `json:"confirm"`
			Pacing  pacing `json:"pacing"`
		}
		typ, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384))
		dec.DisallowUnknownFields()
		if typ != "application/json" || dec.Decode(&req) != nil || dec.Decode(new(any)) != io.EOF || !req.Confirm || strings.TrimSpace(req.Prompt) == "" || len([]rune(req.Prompt)) > 1500 || strings.ContainsRune(req.Prompt, 0) || !req.Pacing.valid() {
			reply(w, 400, nil)
			return
		}
		choices := append(installed(), engines...)
		if e, ok := online(req.Engine); ok {
			choices = append(choices, e)
		}
		for _, e := range choices {
			if e.ID != req.Engine {
				continue
			}
			host.mu.Lock()
			if host.current != nil {
				host.mu.Unlock()
				reply(w, 429, nil)
				return
			}
			ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
			j := &job{id: rand.Text(), cancel: cancel, answer: result{State: "running"}}
			host.current = j
			host.mu.Unlock()
			go host.render(j, ctx, e, req.Prompt, req.Pacing)
			reply(w, 202, map[string]string{"id": j.id})
			return
		}
		reply(w, 404, nil)
	})
	mux.HandleFunc("GET "+prefix+"render/{job}", func(w http.ResponseWriter, r *http.Request) {
		host.mu.Lock()
		j := host.current
		if j == nil || j.id != r.PathValue("job") {
			host.mu.Unlock()
			reply(w, 404, nil)
			return
		}
		answer := j.answer
		if answer.State != "running" {
			host.current = nil
		}
		host.mu.Unlock()
		reply(w, 200, answer)
	})
	mux.HandleFunc("POST "+prefix+"render/{job}/cancel", func(w http.ResponseWriter, r *http.Request) {
		host.mu.Lock()
		defer host.mu.Unlock()
		if j := host.current; j != nil && j.id == r.PathValue("job") {
			j.cancel()
			host.current = nil
		}
		w.WriteHeader(204)
	})
}
func (s *service) render(j *job, ctx context.Context, e engine, prompt string, pace pacing) {
	defer j.cancel()
	answer, err := s.run(ctx, e, prompt, pace)
	if err != nil || ctx.Err() != nil {
		answer = result{State: "failed"}
		if r, ok := err.(refusal); ok {
			answer.Problem = string(r)
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current != j {
		return
	}
	j.answer = answer
	// Drop abandoned results even if the editor disappeared mid-export.
	id := j.id
	time.AfterFunc(2*time.Minute, func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.current != nil && s.current.id == id {
			s.current = nil
		}
	})
}
