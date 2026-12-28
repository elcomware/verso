package diagnostics

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/domain/telemetry"
)

type deviceKey struct{}

// IPC is applied inside Bridge.Request. An HTTP client cannot provide this
// context capability by adding request headers or changing a URL.
func (d *Log) IPC(ctx context.Context) context.Context {
	if d == nil || d.host != "native" {
		return ctx
	}
	return context.WithValue(ctx, deviceKey{}, d)
}

// Mount is called only on the original personal device store. The workspace
// bridge checks the current generation before delegating under its read lock.
func (d *Log) Mount(mux *http.ServeMux) func() {
	if d == nil || d.host != "native" {
		return func() {}
	}
	d.mu.Lock()
	d.mountID++
	id := d.mountID
	d.owner = true
	d.checkDue(d.now().UTC())
	serve := func(w http.ResponseWriter, r *http.Request) {
		d.mu.Lock()
		current := d.owner && d.mountID == id
		d.mu.Unlock()
		if !current {
			http.NotFound(w, r)
			return
		}
		d.handle(w, r)
	}
	mux.HandleFunc("/api/diagnostics", serve)
	mux.HandleFunc("/api/diagnostics/events", serve)
	d.mu.Unlock()
	return func() {
		d.mu.Lock()
		defer d.mu.Unlock()
		if d.mountID == id {
			d.owner = false
			d.cancelSend()
		}
	}
}

type view struct {
	Available         bool              `json:"available"`
	Enabled           bool              `json:"enabled"`
	Period            int               `json:"periodDays"`
	DeliveryAvailable bool              `json:"deliveryAvailable"`
	Destination       string            `json:"destinationHost,omitempty"`
	DeliveryState     string            `json:"deliveryState"`
	Next              time.Time         `json:"nextAttemptAt,omitzero"`
	Last              time.Time         `json:"lastAttemptAt,omitzero"`
	Retention         int               `json:"retentionDays"`
	Limit             int               `json:"maxBytes"`
	Events            []telemetry.Event `json:"events"`
}

func (d *Log) snapshot() view {
	d.mu.Lock()
	defer d.mu.Unlock()
	out := view{Period: retentionDays, Retention: retentionDays, Limit: maxBytes, DeliveryState: "unavailable", Events: []telemetry.Event{}}
	if d.root == nil {
		return out
	}
	if d.prune(d.now().UTC()) && !d.persist() {
		return out
	}
	out.Available = true
	out.Events = append(out.Events, d.data.Events...)
	if d.destination == "" {
		return out
	}
	out.DeliveryAvailable = true
	out.Destination = d.destination
	out.DeliveryState = "off"
	s := d.data.Reports
	out.Period = s.Period
	if s.Host == "" {
		return out
	}
	out.Enabled = true
	out.Next = s.next()
	out.Last = s.Last
	switch {
	case d.cancel != nil:
		out.DeliveryState = "sending"
	case s.Last.IsZero():
		out.DeliveryState = "scheduled"
	case s.Failed:
		out.DeliveryState = "failed"
	default:
		out.DeliveryState = "sent"
	}
	return out
}

func (d *Log) clear() bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.cancelSend()
	d.data.Events = []telemetry.Event{}
	s := &d.data.Reports
	s.Last = time.Time{}
	s.Failed = false
	if s.Host != "" {
		s.Since = d.now().UTC()
	}
	return d.commit(true)
}

// Accept only small flat JSON objects with known, unique, case-sensitive keys.
func fields(r *http.Request) map[string]any {
	media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || media != "application/json" || r.Header.Get("Content-Encoding") != "" {
		return nil
	}
	raw, err := io.ReadAll(io.LimitReader(r.Body, 513))
	if err != nil || len(raw) > 512 {
		return nil
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	open, err := dec.Token()
	if err != nil || open != json.Delim('{') {
		return nil
	}
	out := map[string]any{}
	for dec.More() {
		token, err := dec.Token()
		key, ok := token.(string)
		if err != nil || !ok || out[key] != nil {
			return nil
		}
		v, err := dec.Token()
		if err != nil {
			return nil
		}
		switch key {
		case "code", "confirmHost":
			_, ok = v.(string)
		case "enabled":
			_, ok = v.(bool)
		case "periodDays":
			ok = v == json.Number("1") || v == json.Number("7")
		default:
			return nil
		}
		if !ok {
			return nil
		}
		out[key] = v
	}
	if end, err := dec.Token(); err != nil || end != json.Delim('}') || dec.Decode(new(any)) != io.EOF {
		return nil
	}
	return out
}

func (d *Log) handle(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if r.Context().Value(deviceKey{}) != d || r.Header.Get("X-Studio-Workspace") != w.Header().Get("X-Studio-Workspace") {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	reject := func(status int) {
		w.WriteHeader(status)
		_, _ = io.WriteString(w, `{"error":"Diagnostic request unavailable."}`)
	}
	if r.URL.RawQuery != "" || r.URL.ForceQuery || r.URL.RawPath != "" {
		reject(400)
		return
	}
	if r.URL.Path == "/api/diagnostics/events" {
		if r.Method != "POST" {
			reject(405)
			return
		}
		values := fields(r)
		code, _ := values["code"].(string)
		if len(values) != 1 || !telemetry.Code(code).Editor() {
			reject(400)
			return
		}
		if !d.record(telemetry.Code(code), "editor", 0) {
			reject(503)
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	switch r.Method {
	case "GET":
	case "DELETE":
		if !d.clear() {
			reject(503)
			return
		}
	case "PUT":
		values := fields(r)
		enabled, ok := values["enabled"].(bool)
		confirm, _ := values["confirmHost"].(string)
		period := 7
		if values["periodDays"] == json.Number("1") {
			period = 1
		}
		if !ok || values["periodDays"] == nil || values["code"] != nil || enabled != (confirm != "") ||
			(enabled && d.destination != confirm) {
			reject(400)
			return
		}
		if !d.configure(enabled, period, confirm) {
			reject(503)
			return
		}
	default:
		reject(405)
		return
	}
	_ = json.NewEncoder(w).Encode(d.snapshot())
}

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }
func (w *statusWriter) WriteHeader(status int) {
	if w.status == 0 && status >= 200 {
		w.status = status
	}
	w.ResponseWriter.WriteHeader(status)
}
func (w *statusWriter) Write(p []byte) (int, error) {
	if w.status == 0 {
		w.status = 200
	}
	return w.ResponseWriter.Write(p)
}

func area(path string) string {
	name, _, _ := strings.Cut(strings.TrimPrefix(path, "/api/"), "/")
	switch name {
	case "projects", "project-sources", "project-sync":
		return "projects"
	case "articles", "books":
		return "articles"
	case "media":
		return "media"
	case "planner", "deliveries", "channels":
		return "planner"
	case "kits", "packs", "pack-catalog":
		return "library"
	default:
		return "api"
	}
}

// Observe leaves static files and successful responses untouched. Only a
// bounded category and the status survive a failure, never the request path.
func (d *Log) Observe(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.URL.Path, "/api/") || strings.HasPrefix(r.URL.Path, "/api/diagnostics") {
			next.ServeHTTP(w, r)
			return
		}
		out := &statusWriter{ResponseWriter: w}
		defer func() {
			if v := recover(); v != nil {
				if v == http.ErrAbortHandler {
					panic(http.ErrAbortHandler)
				}
				d.record(telemetry.RequestPanic, area(r.URL.Path), 500)
				if out.status != 0 {
					panic(http.ErrAbortHandler)
				}
				w.Header().Del("Content-Length")
				w.Header().Set("Cache-Control", "no-store")
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(500)
				_, _ = io.WriteString(w, `{"error":"The operation could not be completed."}`)
			}
		}()
		next.ServeHTTP(out, r)
		if out.status >= 400 && out.status != 404 {
			d.record(telemetry.RequestFailed, area(r.URL.Path), out.status)
		}
	})
}
