package diagnostics

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/telemetry"
)

func start(t *testing.T, dir string, now *time.Time, host string) (*Log, *http.ServeMux, func()) {
	t.Helper()
	d := open(dir, "native", host, func() time.Time { return *now })
	t.Cleanup(d.Close)
	if !d.snapshot().Available {
		t.Fatal("store unavailable")
	}
	mux := http.NewServeMux()
	leave := d.Mount(mux)
	return d, mux, leave
}

func request(t *testing.T, d *Log, h http.Handler, method, path, body string, want int) string {
	t.Helper()
	r := httptest.NewRequestWithContext(d.IPC(t.Context()), method, path, strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != want {
		t.Fatalf("%s %s returned %d, expected %d: %q", method, path, w.Code, want, w.Body.String())
	}
	return w.Body.String()
}

func TestPrivateBoundedJournal(t *testing.T) {
	dir := t.TempDir()
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	d, _, _ := start(t, dir, &now, "")
	f := filepath.Join(dir, "diagnostics", journal)
	for _, p := range []string{filepath.Dir(f), f} {
		if info, err := os.Stat(p); err != nil || !private(info) {
			t.Fatal("missing private journal", err)
		}
	}
	second := Native(dir, "")
	if second.snapshot().Available {
		t.Fatal("concurrent process could overwrite consent")
	}
	second.Close()
	for range 1000 {
		d.Record(telemetry.ExportWriteFailed)
	}
	if len(d.snapshot().Events) != 2 {
		t.Fatal("an error storm must not fill the journal")
	}
	d.Record(telemetry.Code("private name"))
	if d.record(telemetry.RequestFailed, "/secret", 500) || d.record(telemetry.RequestFailed, "api", 999) {
		t.Fatal("unknown label/status accepted")
	}
	for range maxEvents + 5 {
		now = now.Add(time.Minute)
		d.record(telemetry.RequestFailed, "projects", 500)
	}
	raw, err := os.ReadFile(f)
	if err != nil || len(raw) > maxBytes || !json.Valid(raw) || len(d.snapshot().Events) != maxEvents {
		t.Fatal("journal not bounded", err)
	}
	now = now.Add(retention)
	d.tick()
	if got := d.snapshot(); len(got.Events) != 0 {
		t.Fatal("expired events", got)
	}
	d.Close()
	d.Close()
	d, _, _ = start(t, dir, &now, "")
	if got := d.snapshot().Events; len(got) != 2 || got[0].Code != telemetry.Stopped || got[1].Code != telemetry.Started {
		t.Fatal("normal restart", got)
	}
}

func TestRecoveryAndCorruptConsent(t *testing.T) {
	dir := t.TempDir()
	now := time.Now().UTC()
	d, _, _ := start(t, dir, &now, "collector.invalid")
	if !d.configure(true, 1, "collector.invalid") {
		t.Fatal("enable")
	}
	d.Record(telemetry.Ready)
	file := filepath.Join(dir, "diagnostics", journal)
	before, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	d.Close()
	// Reproduce the exact disk state after termination during an atomic write.
	if err = os.WriteFile(file, before, 0600); err != nil {
		t.Fatal(err)
	}
	temp := filepath.Join(filepath.Dir(file), temporary)
	if err = os.WriteFile(temp, []byte("partial private text"), 0600); err != nil {
		t.Fatal(err)
	}
	d, _, _ = start(t, dir, &now, "collector.invalid")
	got := d.snapshot()
	if len(got.Events) < 2 || got.Events[len(got.Events)-2].Code != telemetry.Interrupted || !got.Enabled {
		t.Fatal(got)
	}
	if _, err := os.Stat(temp); !os.IsNotExist(err) {
		t.Fatal("temporary file survived")
	}
	d.Close()
	for _, bad := range [][]byte{
		before[:len(before)/2],
		bytes.Replace(before, []byte("app.started"), []byte("secret"), 1),
		bytes.Replace(before, []byte(`"running":true`), []byte(`"running":true,"secret":true`), 1),
		bytes.Repeat([]byte("X"), maxBytes+1),
	} {
		if err = os.WriteFile(file, bad, 0600); err != nil {
			t.Fatal(err)
		}
		d, _, _ = start(t, dir, &now, "collector.invalid")
		got = d.snapshot()
		if got.Enabled || len(got.Events) != 1 || got.Events[0].Code != telemetry.Started {
			t.Fatal("damaged file trusted", got)
		}
		d.Close()
	}
}

func TestInvalidStorageNeverBlocksStudio(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("symlink permissions vary")
	}
	for _, name := range []string{"", journal, temporary, ".lock"} {
		dir := t.TempDir()
		target := t.TempDir()
		if name != "" {
			if err := os.Mkdir(filepath.Join(dir, "diagnostics"), 0700); err != nil {
				t.Fatal(err)
			}
			target = filepath.Join(target, "private")
			if err := os.WriteFile(target, []byte("unchanged"), 0600); err != nil {
				t.Fatal(err)
			}
		}
		if err := os.Symlink(target, filepath.Join(dir, "diagnostics", name)); err != nil {
			t.Fatal(err)
		}
		d := Server(dir)
		if d.snapshot().Available {
			t.Fatal("accepted symlink", name)
		}
		d.Record(telemetry.RunFailed)
		request(t, nil, d.Observe(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(503) })), "GET", "/api/projects", "", 503)
		d.Close()
		if name != "" {
			if got, _ := os.ReadFile(target); string(got) != "unchanged" {
				t.Fatal("touched link target")
			}
		} else if files, _ := os.ReadDir(target); len(files) > 0 {
			t.Fatal("untrusted directory used")
		}
	}
}

func TestRedactionAndPanicRecovery(t *testing.T) {
	dir := t.TempDir()
	d := Server(dir)
	defer d.Close()
	h := d.Observe(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case "GET":
			w.WriteHeader(200)
		case "POST":
			http.Error(w, "secret body", 422)
		default:
			panic("secret panic")
		}
	}))
	path := "/api/projects/secret?token=secret"
	request(t, nil, h, "GET", path, "", 200)
	request(t, nil, h, "POST", path, "secret title", 422)
	out := request(t, nil, h, "PUT", path, "secret name", 500)
	raw, err := os.ReadFile(filepath.Join(dir, "diagnostics", journal))
	if err != nil || bytes.Contains(raw, []byte("secret")) || strings.Contains(out, "secret") {
		t.Fatal("data escaped", err)
	}
	got := d.snapshot()
	if len(got.Events) != 3 || got.Events[1].Code != telemetry.RequestFailed || got.Events[1].Area != "projects" || got.Events[1].Status != 422 || got.Events[2].Code != telemetry.RequestPanic {
		t.Fatal(got)
	}
}

func TestOwnerOnlyAPI(t *testing.T) {
	now := time.Now().UTC()
	d, mux, leave := start(t, t.TempDir(), &now, "")
	const path = "/api/diagnostics"
	request(t, nil, mux, "GET", path, "", 404)
	body := request(t, d, mux, "GET", path, "", 200)
	if !strings.Contains(body, `"deliveryAvailable":false`) || !strings.Contains(body, `"enabled":false`) || strings.Contains(body, "destinationHost") {
		t.Fatal(body)
	}
	request(t, d, mux, "PUT", path, `{"enabled":true,"periodDays":7,"confirmHost":"collector.invalid"}`, 400)
	for _, bad := range []string{`{}`, `{"code":"app.panic"}`, `{"code":"ui.error","message":"text"}`, `{"code":"ui.error","code":"ui.rejection"}`, `{"Code":"ui.error"}`, `{"code":null}`, `{"code":"ui.error"}{}`, strings.Repeat(" ", 513) + `{"code":"ui.error"}`} {
		request(t, d, mux, "POST", path+"/events", bad, 400)
	}
	for _, code := range []string{"ui.error", "ui.rejection", "ui.render_failed"} {
		request(t, d, mux, "POST", path+"/events", `{"code":"`+code+`"}`, 204)
	}
	if len(d.snapshot().Events) != 4 {
		t.Fatal(d.snapshot())
	}
	if body = request(t, d, mux, "DELETE", path, "", 200); !strings.Contains(body, `"events":[]`) {
		t.Fatal(body)
	}
	leave()
	request(t, d, mux, "GET", path, "", 404)
	server := Server(t.TempDir())
	defer server.Close()
	mux = http.NewServeMux()
	server.Mount(mux)
	request(t, server, mux, "GET", path, "", 404)
}

func TestConcurrentRecordsAndReads(t *testing.T) {
	now := time.Now().UTC()
	d, _, _ := start(t, t.TempDir(), &now, "")
	var group sync.WaitGroup
	for range 40 {
		group.Go(func() {
			d.Record(telemetry.VideoWriteFailed)
			d.snapshot()
			d.tick()
		})
	}
	group.Wait()
	if len(d.snapshot().Events) != 2 {
		t.Fatal("duplicates in same minute")
	}
}

func TestFailedRevocationDoesNotRestoreOldConsent(t *testing.T) {
	now := time.Now().UTC()
	dir := t.TempDir()
	d, mux, _ := start(t, dir, &now, collector)
	request(t, d, mux, "PUT", settings, enableDaily, 200)
	if err := os.WriteFile(filepath.Join(dir, "diagnostics", temporary), []byte("stale"), 0600); err != nil {
		t.Fatal(err)
	}
	request(t, d, mux, "PUT", settings, `{"enabled":false,"periodDays":1}`, 503)
	d.Close()
	d, _, _ = start(t, dir, &now, collector)
	if d.snapshot().Enabled {
		t.Fatal("stale consent resumed")
	}
}
