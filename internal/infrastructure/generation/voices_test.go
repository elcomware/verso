package generation

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func digest(b []byte) string { s := sha256.Sum256(b); return hex.EncodeToString(s[:]) }

func packed(t *testing.T, files map[string]string) []byte {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	for name, body := range files {
		w, err := z.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		_, _ = w.Write([]byte(body))
	}
	if err := z.Close(); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func TestVoiceCatalogue(t *testing.T) {
	packs := map[string]bool{}
	files := []download{pronunciation}
	for _, p := range voicePacks {
		packs[p.ID] = true
		if p.Licence == "" || p.LicenceURL == "" || p.Credit == "" || p.Source == "" {
			t.Error(p.ID, "needs its licence and credit")
		}
		files = append(files, p.files...)
	}
	for _, programs := range speechPrograms {
		files = append(files, programs...)
	}
	for _, f := range files {
		if len(f.SHA) != 64 || f.Size < 1 || !strings.HasPrefix(f.URL, "https://") || strings.Contains(f.URL, "/main/") {
			t.Error("not pinned:", f.URL)
		}
	}
	seen, languages := map[string]bool{}, map[string]bool{}
	for _, v := range voiceList {
		if seen[v.ID] || !safeName.MatchString(v.ID) || !packs[v.Pack] {
			t.Error("bad voice", v.ID)
		}
		if raw, err := voiceSamples.ReadFile("samples/" + v.ID + ".mp3"); err != nil || len(raw) < 10000 {
			t.Error("no sample for", v.ID)
		}
		seen[v.ID] = true
		languages[v.Language[:2]] = true
	}
	if !languages["en"] || !languages["fr"] {
		t.Error("English and French voices are required")
	}
}

// A small speaking program records its arguments and writes a WAV.
const speaker = `#!/bin/sh
for a; do case "$a" in --output-filename=*) out="${a#--output-filename=}";; esac; done
printf '%s\n' "$@" > "$(dirname "$0")/said"
printf 'RIFF\044\000\000\000WAVEfmt ' > "$out"
`

func testVoices(t *testing.T, handler http.HandlerFunc) (*voices, *http.ServeMux) {
	if runtime.GOOS == "windows" {
		t.Skip("the stand-in program is a shell script")
	}
	host := httptest.NewServer(handler)
	t.Cleanup(host.Close)
	program := packed(t, map[string]string{"x.data/data/bin/sherpa-onnx-offline-tts": speaker, "x.data/data/bin/other": "no", "../../escape": "no"})
	tables := packed(t, map[string]string{"piper/espeak-ng-data/phontab": "p", "piper/espeak-ng-data/fr_dict": "f", "piper/espeak-ng-data/ru_dict": "r", "piper/espeak-ng-data/lang/roa/fr": "l"})
	model := bytes.Repeat([]byte("voice"), 40000)
	content := map[string][]byte{"/program": program, "/tables": tables, "/model": model}
	if handler == nil {
		host.Config.Handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(content[r.URL.Path]))
		})
	}
	file := func(name, path string) download {
		return download{name, host.URL + path, int64(len(content[path])), digest(content[path])}
	}
	v := newVoices(t.TempDir())
	v.client = host.Client()
	v.programs, v.speech = []download{file("", "/program")}, file("", "/tables")
	v.packs = []voicePack{{ID: "siwis", Family: "Piper", Credit: "Credit", model: "m.onnx", files: []download{file("m.onnx", "/model")}}}
	v.list = []voice{{ID: "piper_siwis", Pack: "siwis", Name: "Siwis", Language: "fr-FR"}}
	mux := http.NewServeMux()
	v.mount(mux)
	mountWith(mux, nil, false, runEngine, v.engines, func(string) (engine, bool) { return engine{}, false })
	return v, mux
}
func settle(t *testing.T, v *voices) string {
	for range 500 {
		v.mu.Lock()
		state := ""
		if v.job != nil {
			state = v.job.State
		}
		v.mu.Unlock()
		if state != "running" {
			return state
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("install did not finish")
	return ""
}

func TestInstallSpeakRemove(t *testing.T) {
	v, mux := testVoices(t, nil)
	if w := runRequest(mux, "POST", "voices/unknown/install", ""); w.Code != 404 {
		t.Fatal(w.Code)
	}
	if w := runRequest(mux, "GET", "engines", ""); strings.Contains(w.Body.String(), "piper_siwis") {
		t.Fatal("listed before installation")
	}
	// Leave part of the model behind, as an interrupted download would.
	parts := filepath.Join(v.dir, "downloads")
	_ = os.MkdirAll(parts, 0700)
	partial := filepath.Join(parts, digest([]byte(v.packs[0].files[0].URL)))
	if err := os.WriteFile(partial, bytes.Repeat([]byte("voice"), 100), 0600); err != nil {
		t.Fatal(err)
	}
	if w := runRequest(mux, "POST", "voices/siwis/install", ""); w.Code != 202 {
		t.Fatal(w.Code)
	}
	if state := settle(t, v); state != "" {
		t.Fatal(state)
	}
	if _, err := os.Stat(filepath.Join(v.dir, "engine/espeak-ng-data/ru_dict")); err == nil {
		t.Fatal("unneeded table kept")
	}
	if w := runRequest(mux, "GET", "engines", ""); !strings.Contains(w.Body.String(), "piper_siwis") || strings.Contains(w.Body.String(), v.dir) {
		t.Fatal(w.Body.String())
	}
	w := runRequest(mux, "POST", "render", `{"engine":"piper_siwis","prompt":"--sid=9 Bonjour\nà tous","confirm":true}`)
	var started struct{ ID string }
	if w.Code != 202 || json.Unmarshal(w.Body.Bytes(), &started) != nil {
		t.Fatal(w.Code)
	}
	var answer result
	for range 300 {
		w = runRequest(mux, "GET", "render/"+started.ID, "")
		_ = json.Unmarshal(w.Body.Bytes(), &answer)
		if answer.State != "running" {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if answer.State != "ready" || answer.Type != "audio/wav" {
		t.Fatal(answer)
	}
	said, err := os.ReadFile(filepath.Join(v.dir, "engine/bin/said"))
	if err != nil || !strings.HasSuffix(string(said), "\n--\n--sid=9 Bonjour à tous\n") {
		t.Fatal(string(said), err)
	}
	if w = runRequest(mux, "POST", "voices/siwis/remove", ""); w.Code != 204 || len(v.engines()) != 0 {
		t.Fatal(w.Code)
	}
}

func TestCorruptVoiceIsRefused(t *testing.T) {
	v, mux := testVoices(t, nil)
	v.packs[0].files[0].SHA = strings.Repeat("0", 64)
	runRequest(mux, "POST", "voices/siwis/install", "")
	if state := settle(t, v); state != "corrupt" || len(v.engines()) != 0 {
		t.Fatal(state)
	}
}

func TestStopInstall(t *testing.T) {
	arrived := make(chan struct{}, 4)
	v, mux := testVoices(t, func(w http.ResponseWriter, r *http.Request) {
		arrived <- struct{}{}
		<-r.Context().Done()
	})
	runRequest(mux, "POST", "voices/siwis/install", "")
	<-arrived
	if w := runRequest(mux, "POST", "voices/siwis/install", ""); w.Code != 409 {
		t.Fatal(w.Code)
	}
	runRequest(mux, "POST", "voices/stop", "")
	if state := settle(t, v); state != "" {
		t.Fatal(state)
	}
}

func TestElevenlabsAccount(t *testing.T) {
	const key = "sk_0123456789abcdef0123456789"
	quota := false
	host := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("xi-api-key") != key {
			w.WriteHeader(401)
			return
		}
		switch r.URL.Path {
		case "/v2/voices":
			_, _ = w.Write([]byte(`{"voices":[{"voice_id":"abc","name":"Rachel","labels":{"accent":"american","gender":"female"}},{"voice_id":"../bad","name":"Bad"}]}`))
		case "/v1/text-to-speech/abc":
			var body map[string]any
			_ = json.NewDecoder(r.Body).Decode(&body)
			if quota {
				w.WriteHeader(401)
				_, _ = w.Write([]byte(`{"detail":{"status":"quota_exceeded"}}`))
				return
			}
			if body["text"] != "Bonjour" || body["model_id"] != elevenModel {
				w.WriteHeader(400)
				return
			}
			_, _ = w.Write([]byte{0xff, 0xfb, 0x90, 0x64, 0})
		default:
			w.WriteHeader(404)
		}
	}))
	defer host.Close()
	file := filepath.Join(t.TempDir(), "voices", "elevenlabs.key")
	e := newElevenlabs(host.URL, file)
	mux := http.NewServeMux()
	e.mount(mux)
	w := runRequest(mux, "POST", "online/connect", `{"key":"sk_wrong_wrong_wrong_wrong"}`)
	if w.Code != 422 || !strings.Contains(w.Body.String(), `"key"`) || e.connected() {
		t.Fatal(w.Code, w.Body.String())
	}
	if w = runRequest(mux, "POST", "online/connect", `{"key":"`+key+`"}`); w.Code != 204 {
		t.Fatal(w.Code, w.Body.String())
	}
	info, err := os.Stat(file)
	if err != nil || runtime.GOOS != "windows" && info.Mode().Perm() != 0600 {
		t.Fatal(err)
	}
	w = runRequest(mux, "GET", "online", "")
	if !strings.Contains(w.Body.String(), "Rachel") || strings.Contains(w.Body.String(), key) || strings.Contains(w.Body.String(), "bad") {
		t.Fatal(w.Body.String())
	}
	// The key survives a restart, and only a listed voice can be used.
	e = newElevenlabs(host.URL, file)
	chosen, ok := e.engine("elevenlabs.abc")
	if !ok {
		t.Fatal("not connected after restart")
	}
	got, err := chosen.speak(context.Background(), line{Text: "Bonjour", Speed: 1})
	if err != nil || got.Type != "audio/mpeg" {
		t.Fatal(got.Type, err)
	}
	other, _ := e.engine("elevenlabs.other")
	if _, err = other.speak(context.Background(), line{Text: "Bonjour", Speed: 1}); err == nil {
		t.Fatal("unlisted voice accepted")
	}
	quota = true
	if _, err = chosen.speak(context.Background(), line{Text: "Bonjour", Speed: 1}); reason(err) != "credits" {
		t.Fatal(err)
	}
	if e.disconnect() != nil || e.connected() {
		t.Fatal("still connected")
	}
	if _, err = os.Stat(file); !os.IsNotExist(err) {
		t.Fatal("key left behind")
	}
}
