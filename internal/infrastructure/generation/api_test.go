package generation

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

func fixture() engine {
	return engine{descriptor: descriptor{ID: "pottery", Kind: "image", Model: "Local image", Provider: "ComfyUI", Licence: "Review the model card", Format: "Square"},
		LocalOnly: true, Port: 8188, Output: "9", Workflow: json.RawMessage(`{"6":{"class_type":"CLIPTextEncode","inputs":{"text":"$prompt"}},"3":{"class_type":"KSampler","inputs":{"seed":"$seed"}},"9":{"class_type":"SaveImage","inputs":{"images":["8",0]}}}`)}
}
func TestLocalGenerationConfiguration(t *testing.T) {
	cfg := filepath.Join(t.TempDir(), "engines.json")
	check := func(e engine, n int) {
		data, err := json.Marshal([]engine{e})
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(cfg, data, 0600); err != nil {
			t.Fatal(err)
		}
		if got := len(load(cfg)); got != n {
			t.Fatalf("wanted %d engines, got %d", n, got)
		}
	}
	check(fixture(), 1)
	e := fixture()
	e.LocalOnly = false
	check(e, 0)
	e = fixture()
	e.Port = 80
	check(e, 0)
	for _, replace := range []string{"RemoteModel", "LoadImage", "SomePlugin", "SaveAudio"} {
		e = fixture()
		e.Workflow = json.RawMessage(strings.Replace(string(e.Workflow), "KSampler", replace, 1))
		check(e, 0)
	}
	e = fixture()
	e.Workflow = json.RawMessage(strings.Replace(string(e.Workflow), "$prompt", "fixed text", 1))
	check(e, 0)
}
func runRequest(mux *http.ServeMux, method, path, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, prefix+path, strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	return w
}

const draft = `{"engine":"pottery","prompt":"A hand-thrown bowl","confirm":true}`

func start(t *testing.T, mux *http.ServeMux) string {
	w := runRequest(mux, "POST", "render", draft)
	var response struct{ ID string }
	if w.Code != 202 || json.Unmarshal(w.Body.Bytes(), &response) != nil || response.ID == "" {
		t.Fatal(w.Code, w.Body.String())
	}
	return "render/" + response.ID
}
func TestIsolatedGenerationConsent(t *testing.T) {
	mux := http.NewServeMux()
	stopped := make(chan struct{})
	mount(mux, []engine{fixture()}, true, func(ctx context.Context, e engine, prompt string, _ pacing) (result, error) {
		<-ctx.Done()
		close(stopped)
		return result{}, ctx.Err()
	})
	w := runRequest(mux, "GET", "engines", "")
	if w.Code != 200 || strings.Contains(w.Body.String(), "workflow") || strings.Contains(w.Body.String(), "port") {
		t.Fatal(w.Body)
	}
	for _, s := range []string{strings.Replace(draft, "true", "false", 1), strings.Replace(draft, "pottery", "cloud", 1), draft + "{}", strings.Replace(draft, "A hand-thrown bowl", strings.Repeat("a", 1501), 1), strings.Replace(draft, "true", `true,"workflow":{}`, 1)} {
		if got := runRequest(mux, "POST", "render", s); got.Code != 400 && got.Code != 404 {
			t.Fatal(got.Code)
		}
	}
	ticket := start(t, mux)
	if w := runRequest(mux, "POST", "render", draft); w.Code != 429 {
		t.Fatal(w.Code)
	}
	if w := runRequest(mux, "GET", ticket, ""); w.Code != 200 || !strings.Contains(w.Body.String(), "running") {
		t.Fatal(w.Body)
	}
	other := http.NewServeMux()
	mount(other, []engine{fixture()}, true, runEngine)
	if w := runRequest(other, "GET", ticket, ""); w.Code != 404 {
		t.Fatal(w.Code)
	}
	if w := runRequest(mux, "POST", ticket+"/cancel", ""); w.Code != 204 {
		t.Fatal(w.Code)
	}
	select {
	case <-stopped:
	case <-time.After(time.Second):
		t.Fatal("render not stopped")
	}
	if w := runRequest(mux, "GET", ticket, ""); w.Code != 404 {
		t.Fatal("cancelled render returned data")
	}
}
func TestComfyLoopback(t *testing.T) {
	var pic bytes.Buffer
	if err := png.Encode(&pic, image.NewRGBA(image.Rect(0, 0, 2, 3))); err != nil {
		t.Fatal(err)
	}
	var name string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/prompt":
			var body struct{ Prompt map[string]node }
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				t.Error(err)
				return
			}
			if body.Prompt["6"].Inputs["text"] != "A hand-thrown bowl" || body.Prompt["3"].Inputs["seed"] == "$seed" {
				t.Error("unsafe substitution")
			}
			name = body.Prompt["9"].Inputs["filename_prefix"].(string) + "_0001.png"
			_, _ = w.Write([]byte(`{"prompt_id":"abc-1234"}`))
		case "/history/abc-1234":
			_, _ = w.Write([]byte(`{"abc-1234":{"status":{"status_str":"success"},"outputs":{"9":{"images":[{"type":"output","filename":"` + name + `","subfolder":""}]}}}}`))
		case "/view":
			if r.URL.Query().Get("filename") != name {
				t.Error("wrong requested output")
			}
			_, _ = w.Write(pic.Bytes())
		default:
			t.Error("unexpected local request", r.URL.Path)
		}
	}))
	defer server.Close()
	cfg := fixture()
	cfg.Port, _ = strconv.Atoi(strings.TrimPrefix(server.URL, "http://127.0.0.1:"))
	mux := http.NewServeMux()
	mount(mux, []engine{cfg}, true, runEngine)
	ticket := start(t, mux)
	for range 100 {
		w := runRequest(mux, "GET", ticket, "")
		var got result
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &got) != nil {
			t.Fatal(w.Code)
		}
		if got.State == "running" {
			time.Sleep(10 * time.Millisecond)
			continue
		}
		if got.State != "ready" || got.Type != "image/png" || !bytes.Equal(got.Data, pic.Bytes()) {
			t.Fatal("wrong result", got.State, got.Type)
		}
		if w := runRequest(mux, "GET", ticket, ""); w.Code != 404 {
			t.Fatal("used ticket still readable")
		}
		return
	}
	t.Fatal("timeout")
}
func TestRejectWrongMedia(t *testing.T) {
	for _, k := range []string{"image", "video", "voice", "audio"} {
		if _, err := validate(k, []byte("not media")); err == nil {
			t.Fatal(k)
		}
	}
	if _, err := bounded(strings.NewReader("abc"), 2); err == nil {
		t.Fatal("oversize")
	}
}
