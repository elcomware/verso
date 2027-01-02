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

func TestGeminiStructuredDirectionAndPrivateKey(t *testing.T) {
	key := "example_test_key_1234567890"
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("x-goog-api-key") != key {
			t.Error("key header missing")
		}
		if r.URL.RawQuery != "" {
			t.Error("key or transcript in query")
		}
		if r.Method == "GET" && r.URL.Path == "/v1beta/models/gemini-3.8-flash-tts" {
			w.Write([]byte(`{"name":"models/gemini-3.8-flash-tts"}`))
			return
		}
		calls++
		var payload struct {
			Model string
			Store bool
			Input []struct {
				Content []struct {
					Text        string
					Annotations []struct{ Style string }
				}
			}
		}
		if r.URL.Path != "/v1beta/interactions" || json.NewDecoder(r.Body).Decode(&payload) != nil || payload.Store || payload.Model != "gemini-3.8-flash-tts" || len(payload.Input) != 1 || len(payload.Input[0].Content) != 3 {
			t.Errorf("wrong request %+v", payload)
			w.WriteHeader(400)
			return
		}
		x := payload.Input[0].Content
		if x[0].Text != "The owl was gentle." || x[1].Text != "Not the scary kind. <giggle>" || x[1].Annotations[0].Style != "sarcastic" || x[2].Annotations[0].Style != "whispering" {
			t.Errorf("wrong transcript/style %+v", x)
		}
		json.NewEncoder(w).Encode(map[string]any{"status": "completed", "steps": []any{map[string]any{"type": "model_output", "content": []any{map[string]any{"type": "audio", "mime_type": "audio/wav", "data": wave(make([]byte, 4800), 24000)}}}}})
	}))
	defer srv.Close()
	provider := newGemini(srv.URL, filepath.Join(t.TempDir(), "gemini.key"), true)
	if err := provider.connect(context.Background(), key, true); err != nil {
		t.Fatal(err)
	}
	e, ok := provider.engine("gemini.en.Kore")
	if !ok || e.DirectionMode != "gemini" {
		t.Fatal("missing configured voice")
	}
	prompt := "The owl was gentle. [sarcastically] Not the scary kind. [giggles] [whispers] Even birds listened."
	answer, err := runEngine(context.Background(), e, prompt, pacing{})
	if err != nil || answer.State != "ready" || calls != 1 {
		t.Fatalf("render %s %v calls %d", answer.State, err, calls)
	}
	if _, err = runEngine(context.Background(), e, "A word. [smacks lips] Another.", pacing{}); err == nil || calls != 1 {
		t.Fatalf("unsupported cue reached provider %v %d", err, calls)
	}
	if err = provider.disconnect(); err != nil {
		t.Fatal(err)
	}
	if _, ok = provider.engine("gemini.en.Kore"); ok {
		t.Fatal("disconnected voice remains available")
	}
}

func TestGeminiDefaultDenyAndExplicitEligibility(t *testing.T) {
	const token = "example_test_key_1234567890"
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Write([]byte(`{"name":"models/gemini-3.8-flash-tts"}`))
	}))
	defer server.Close()
	file := filepath.Join(t.TempDir(), "gemini.key")
	if err := os.WriteFile(file, []byte(token+"\n"), 0600); err != nil {
		t.Fatal(err)
	}
	denied := newGemini(server.URL, file, false)
	mux := http.NewServeMux()
	denied.mount(mux)
	state := httptest.NewRecorder()
	mux.ServeHTTP(state, httptest.NewRequest("GET", prefix+"gemini", nil))
	var result struct {
		Available, Connected bool
		Engines              []descriptor
	}
	if json.Unmarshal(state.Body.Bytes(), &result) != nil || result.Available || result.Connected || len(result.Engines) != 0 {
		t.Fatal("disabled host exposed account", state.Body.String())
	}
	post := func(handler http.Handler, body string) *httptest.ResponseRecorder {
		r := httptest.NewRecorder()
		handler.ServeHTTP(r, httptest.NewRequest("POST", prefix+"gemini/connect", strings.NewReader(body)))
		return r
	}
	if r := post(mux, `{"key":"example_test_key_1234567890","eligible":true}`); r.Code != 422 || calls != 0 {
		t.Fatal("disabled host contacted Google", r.Code, calls)
	}
	legacy := newGemini(server.URL, file, true)
	if len(legacy.engines()) != 0 {
		t.Fatal("pre-eligibility raw key became connected without new adult-use confirmation")
	}
	allowed := newGemini(server.URL, filepath.Join(t.TempDir(), "gemini.key"), true)
	enabled := http.NewServeMux()
	allowed.mount(enabled)
	if r := post(enabled, `{"key":"example_test_key_1234567890"}`); r.Code != 422 || calls != 0 {
		t.Fatal("missing user eligibility accepted", r.Code, calls)
	}
	if r := post(enabled, `{"key":"example_test_key_1234567890","eligible":true}`); r.Code != 204 || calls != 1 {
		t.Fatal("eligible connect failed", r.Code, calls)
	}
	if len(allowed.engines()) == 0 {
		t.Fatal("eligible host missing choices")
	}
	reopened := newGemini(server.URL, allowed.file, true)
	if len(reopened.engines()) == 0 || calls != 1 {
		t.Fatal("reviewed private connection not restored or made an external request")
	}
	e, _ := allowed.engine("gemini.en.Kore")
	if _, err := runEngine(context.Background(), e, "Hello.", pacing{Speed: .9}); reason(err) != "voiceSpeed" || calls != 1 {
		t.Fatal("numeric speed submitted upstream", err, calls)
	}
}
