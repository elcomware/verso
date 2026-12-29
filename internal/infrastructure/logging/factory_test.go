package logging_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/domain/telemetry"
	"github.com/elcomware/verso/internal/infrastructure/logging"
)

func TestOffDiscardsEventsWithoutDisablingPanicShield(t *testing.T) {
	t.Setenv("STUDIO_LOG_MODE", "off")
	t.Setenv("STUDIO_DIAGNOSTICS_ORIGIN", "invalid")
	for _, native := range []bool{false, true} {
		dir := filepath.Join(t.TempDir(), "unopened")
		j, err := logging.New(dir, native)
		if err != nil || j == nil {
			t.Fatalf("off must provide a journal: %v", err)
		}
		j.Record(telemetry.Ready)
		mux := http.NewServeMux()
		leave := j.Mount(mux)
		mux.HandleFunc("/api/projects", func(http.ResponseWriter, *http.Request) { panic("private") })
		handler := j.Observe(mux)
		for path, want := range map[string]int{"/api/diagnostics": 404, "/api/projects": 500} {
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, httptest.NewRequestWithContext(j.IPC(t.Context()), "GET", path, nil))
			if w.Code != want || strings.Contains(w.Body.String(), "private") {
				t.Fatalf("%s: got %d", path, w.Code)
			}
		}
		leave()
		j.Close()
		j.End()
		if _, err = os.Stat(dir); !os.IsNotExist(err) {
			t.Fatal("disabled journal opened storage")
		}
	}
}

func TestInvalidSelectionDoesNotOpenStorage(t *testing.T) {
	for _, test := range []struct{ mode, origin string }{
		{"console", ""}, {"FILE", ""}, {"file ", ""},
		{"file", "http://collector.invalid"}, {"", "https://user:private@collector.invalid"},
	} {
		t.Setenv("STUDIO_LOG_MODE", test.mode)
		t.Setenv("STUDIO_DIAGNOSTICS_ORIGIN", test.origin)
		dir := filepath.Join(t.TempDir(), "unopened")
		j, err := logging.New(dir, true)
		if j != nil || err == nil {
			t.Fatalf("unexpected mode result %q: %v", test.mode, err)
		}
		if strings.Contains(err.Error(), "private") {
			t.Fatal("returned raw destination")
		}
		if _, err = os.Stat(dir); !os.IsNotExist(err) {
			t.Fatal("invalid configuration opened storage")
		}
	}
}

func TestNativeConsentAndScope(t *testing.T) {
	t.Setenv("STUDIO_LOG_MODE", "file")
	t.Setenv("STUDIO_DIAGNOSTICS_ORIGIN", "https://collector.invalid")
	j, err := logging.New(t.TempDir(), true)
	if err != nil || j == nil {
		t.Fatal(err)
	}
	defer j.Close()
	mux := http.NewServeMux()
	leave := j.Mount(mux)
	defer leave()
	j.Record(telemetry.Ready)
	snapshot := func(ipc bool, want int) []byte {
		ctx := t.Context()
		if ipc {
			ctx = j.IPC(ctx)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequestWithContext(ctx, "GET", "/api/diagnostics", nil))
		if w.Code != want {
			t.Fatalf("got %d, want %d", w.Code, want)
		}
		return w.Body.Bytes()
	}
	snapshot(false, 404)
	var state struct {
		Destination string            `json:"destinationHost"`
		Enabled     bool              `json:"enabled"`
		Limit       int               `json:"maxBytes"`
		Retention   int               `json:"retentionDays"`
		Events      []telemetry.Event `json:"events"`
	}
	if err = json.Unmarshal(snapshot(true, 200), &state); err != nil {
		t.Fatal(err)
	}
	if state.Destination != "collector.invalid" || state.Enabled || state.Retention != 7 || state.Limit != 64<<10 || len(state.Events) != 2 || state.Events[1].Code != telemetry.Ready {
		t.Fatalf("unexpected initial state %+v", state)
	}
	leave()
	snapshot(true, 404)
}

func TestServerDefaultAndPanicRedaction(t *testing.T) {
	t.Setenv("STUDIO_LOG_MODE", "")
	t.Setenv("STUDIO_DIAGNOSTICS_ORIGIN", "https://collector.invalid")
	dir := t.TempDir()
	j, err := logging.New(dir, false)
	if err != nil || j == nil {
		t.Fatal(err)
	}
	defer j.Close()
	mux := http.NewServeMux()
	defer j.Mount(mux)()
	w := httptest.NewRecorder()
	j.Observe(mux).ServeHTTP(w, httptest.NewRequestWithContext(j.IPC(t.Context()), "GET", "/api/diagnostics", nil))
	if w.Code != 404 {
		t.Fatal("server exposed journal")
	}
	func() {
		defer func() {
			if recover() != "private" {
				t.Error("panic changed")
			}
		}()
		defer j.End()
		panic("private")
	}()
	raw, err := os.ReadFile(filepath.Join(dir, "diagnostics", "events.json"))
	if err != nil {
		t.Fatal(err)
	}
	data := string(raw)
	if strings.Contains(data, "private") || strings.Contains(data, "collector.invalid") || !strings.Contains(data, "app.panic") || !strings.Contains(data, "app.stopped") {
		t.Fatal("invalid redaction or shutdown")
	}
}
