package diagnostics

import (
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/telemetry"
)

type mockTransport func(*http.Request) (*http.Response, error)

func (m mockTransport) RoundTrip(r *http.Request) (*http.Response, error) { return m(r) }

const collector = "collector.invalid"
const settings = "/api/diagnostics"
const enableDaily = `{"enabled":true,"periodDays":1,"confirmHost":"collector.invalid"}`

func TestDestinationIsOperatorOnly(t *testing.T) {
	for _, bad := range []string{"", "http://collector.invalid", "https://localhost", "https://a.localhost", "https://127.0.0.1", "https://[::1]", "https://user:secret@collector.invalid", "https://collector.invalid:80", "https://collector.invalid/path", "https://collector.invalid?query", "https://collector.invalid#fragment", "https://collector.invalid\n", "https://x-.invalid", "https://x.internal"} {
		if destinationHost(bad) != "" {
			t.Fatalf("accepted %q", bad)
		}
	}
	for _, bad := range []string{"127.0.0.1:443", "[::1]:443", "[::ffff:127.0.0.1]:443", "[fe80::1]:443", "10.0.0.1:443", "192.168.0.1:443", "100.64.0.1:443", "169.254.169.254:443", "0.0.0.0:443"} {
		if publicAddress(bad) {
			t.Fatalf("accepted %q", bad)
		}
	}
	if destinationHost("https://"+collector+"/") != collector {
		t.Fatal("missing configured origin")
	}
	now := time.Now().UTC()
	d, mux, _ := start(t, t.TempDir(), &now, collector)
	for _, bad := range []string{`{"enabled":true,"periodDays":1}`, `{"enabled":true,"periodDays":1,"confirmHost":"elsewhere.invalid"}`, `{"enabled":true,"periodDays":2,"confirmHost":"collector.invalid"}`, `{"enabled":true,"periodDays":1,"confirmHost":"collector.invalid","url":"https://elsewhere.invalid"}`, `{"enabled":true,"enabled":false,"periodDays":1,"confirmHost":"collector.invalid"}`} {
		request(t, d, mux, "PUT", settings, bad, 400)
	}
	if got := d.snapshot(); got.Enabled || got.Destination != collector || got.DeliveryState != "off" {
		t.Fatal(got)
	}
}

func TestDailyReportsOnlyAfterConsent(t *testing.T) {
	now := time.Now().UTC()
	dir := t.TempDir()
	d, mux, _ := start(t, dir, &now, collector)
	calls := 0
	d.transport = mockTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		body, _ := io.ReadAll(r.Body)
		if r.Method != "POST" || r.URL.String() != "https://collector.invalid/v1/diagnostics" || len(r.Header) != 2 ||
			r.Header.Get("Content-Type") != "application/json" || r.Header.Get("User-Agent") != "Verso" ||
			string(body) != `{"counts":{"request.failed":1,"ui.error":1}}` {
			t.Fatalf("unexpected report %+v %s", r.Header, body)
		}
		return &http.Response{StatusCode: 204, Body: http.NoBody}, nil
	})
	d.Record(telemetry.Ready)
	d.Record(telemetry.ExportOpenFailed)
	now = now.Add(48 * time.Hour)
	d.tick()
	if calls != 0 {
		t.Fatal("sent without consent")
	}
	request(t, d, mux, "PUT", settings, enableDaily, 200)
	now = now.Add(time.Hour)
	d.record(telemetry.RequestFailed, "projects", 422)
	request(t, d, mux, "POST", settings+"/events", `{"code":"ui.error"}`, 204)
	d.tick()
	if calls != 0 || d.snapshot().DeliveryState != "scheduled" {
		t.Fatal("sent early")
	}
	now = now.Add(23 * time.Hour)
	d.tick()
	d.tick()
	if got := d.snapshot(); calls != 1 || got.DeliveryState != "sent" || !got.Last.Equal(now) || !got.Next.Equal(now.Add(24*time.Hour)) {
		t.Fatal(calls, got)
	}
	d.Close()
	d, mux, _ = start(t, dir, &now, collector)
	d.transport = mockTransport(func(r *http.Request) (*http.Response, error) {
		t.Fatal("re-sent a window or sent after revocation")
		return nil, nil
	})
	d.Record(telemetry.Ready)
	d.tick()
	if got := d.snapshot(); !got.Enabled || got.DeliveryState != "sent" {
		t.Fatal("lost prior state", got)
	}
	now = now.Add(time.Hour)
	d.Record(telemetry.ExportWriteFailed)
	request(t, d, mux, "PUT", settings, `{"enabled":false,"periodDays":1}`, 200)
	now = now.Add(2 * 24 * time.Hour)
	d.tick()
	if d.snapshot().Enabled {
		t.Fatal("revocation failed")
	}
}

func TestWeeklyReportsNoRedirectReplayOrTransfer(t *testing.T) {
	dir := t.TempDir()
	now := time.Now().UTC()
	d, mux, _ := start(t, dir, &now, collector)
	calls := 0
	d.transport = mockTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		if calls > 1 {
			t.Fatal("followed redirect or replayed failed attempt")
		}
		return &http.Response{StatusCode: 307, Header: http.Header{"Location": {"https://elsewhere.invalid/private"}}, Body: io.NopCloser(strings.NewReader("secret"))}, nil
	})
	d.Record(telemetry.Ready)
	request(t, d, mux, "PUT", settings, `{"periodDays":7,"enabled":true,"confirmHost":"collector.invalid"}`, 200)
	now = now.Add(time.Hour)
	d.Record(telemetry.VideoFinishFailed)
	now = now.Add(6 * 24 * time.Hour)
	d.tick()
	if calls != 0 {
		t.Fatal("early weekly report")
	}
	now = now.Add(23 * time.Hour)
	d.tick()
	d.tick()
	if calls != 1 || d.snapshot().DeliveryState != "failed" {
		t.Fatal("redirect must fail", calls, d.snapshot())
	}
	d.Close()
	d, _, _ = start(t, dir, &now, "new.invalid")
	if d.snapshot().Enabled {
		t.Fatal("deployment changed without renewed consent")
	}
}

func TestCancellationAndPause(t *testing.T) {
	for _, reason := range []string{"disable", "clear", "switch", "shutdown"} {
		t.Run(reason, func(t *testing.T) {
			now := time.Now().UTC()
			d, mux, leave := start(t, t.TempDir(), &now, collector)
			entered := make(chan struct{})
			finished := make(chan struct{})
			d.transport = mockTransport(func(r *http.Request) (*http.Response, error) {
				close(entered)
				<-r.Context().Done()
				return nil, r.Context().Err()
			})
			d.Record(telemetry.Ready)
			request(t, d, mux, "PUT", settings, enableDaily, 200)
			now = now.Add(time.Minute)
			d.Record(telemetry.VideoFinishFailed)
			now = now.Add(24 * time.Hour)
			go func() { defer close(finished); d.tick() }()
			select {
			case <-entered:
			case <-time.After(time.Second):
				t.Fatal("report did not start")
			}
			if d.snapshot().DeliveryState != "sending" {
				t.Fatal("not marked in flight")
			}
			switch reason {
			case "disable":
				request(t, d, mux, "PUT", settings, `{"enabled":false,"periodDays":7}`, 200)
			case "clear":
				request(t, d, mux, "DELETE", settings, "", 200)
			case "switch":
				leave()
			case "shutdown":
				d.Close()
			}
			select {
			case <-finished:
			case <-time.After(time.Second):
				t.Fatal("did not cancel")
			}
			got := d.snapshot()
			if reason == "clear" && (len(got.Events) != 0 || !got.Last.IsZero() || !got.Enabled) {
				t.Fatal("cleared state was restored", got)
			}
		})
	}
}

func TestOverdueWindowProcessedOnStartup(t *testing.T) {
	now := time.Now().UTC()
	dir := t.TempDir()
	d, mux, _ := start(t, dir, &now, collector)
	request(t, d, mux, "PUT", settings, enableDaily, 200)
	now = now.Add(time.Hour)
	d.Record(telemetry.VideoFinishFailed)
	d.Close()
	now = now.Add(24 * time.Hour)
	d, _, _ = start(t, dir, &now, collector)
	result := make(chan string, 1)
	d.transport = mockTransport(func(r *http.Request) (*http.Response, error) {
		body, _ := io.ReadAll(r.Body)
		result <- string(body)
		return &http.Response{StatusCode: 204, Body: http.NoBody}, nil
	})
	d.Record(telemetry.Ready)
	select {
	case got := <-result:
		if got != `{"counts":{"video.finish_failed":1}}` {
			t.Fatal(got)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("missed overdue report at startup")
	}
}
