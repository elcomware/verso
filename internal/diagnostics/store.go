// Package diagnostics keeps a small, device-local failure journal. Event names,
// areas and HTTP status codes are the entire data model. Never pass an error,
// request, stack, account, file name or document to the journal.
package diagnostics

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"runtime"
	"slices"
	"sync"
	"time"
)

type Code string

const (
	Started            Code = "app.started"
	Ready              Code = "app.ready"
	Stopped            Code = "app.stopped"
	Interrupted        Code = "app.interrupted"
	StorageFailed      Code = "app.storage_failed"
	ListenFailed       Code = "app.listen_failed"
	RunFailed          Code = "app.run_failed"
	ShutdownFailed     Code = "app.shutdown_failed"
	Panic              Code = "app.panic"
	DispatchFailed     Code = "native.dispatch_failed"
	ExportOpenFailed   Code = "export.open_failed"
	ExportWriteFailed  Code = "export.write_failed"
	ExportFinishFailed Code = "export.finish_failed"
	VideoOpenFailed    Code = "video.open_failed"
	VideoWriteFailed   Code = "video.write_failed"
	VideoFinishFailed  Code = "video.finish_failed"
	uiError            Code = "ui.error"
	uiRejection        Code = "ui.rejection"
	uiRenderFailed     Code = "ui.render_failed"
	requestFailed      Code = "request.failed"
	requestPanic       Code = "request.panic"
	maxBytes                = 64 << 10
	maxEvents               = 512
	retentionDays           = 7
	retention               = retentionDays * 24 * time.Hour
	journal                 = "events.json"
	temporary               = ".events.tmp"
)

type event struct {
	At     time.Time `json:"at"`
	Code   Code      `json:"code"`
	Area   string    `json:"area"`
	Status int       `json:"status,omitempty"`
}

func (e event) valid() bool {
	if e.At.IsZero() || e.At.Location() != time.UTC || e.At.Nanosecond() != 0 {
		return false
	}
	if e.Code == requestFailed || e.Code == requestPanic {
		switch e.Area {
		case "projects", "articles", "media", "planner", "library", "api":
			return e.Status >= 400 && e.Status <= 599 && (e.Code != requestPanic || e.Status == 500)
		}
		return false
	}
	if e.Status != 0 {
		return false
	}
	switch e.Code {
	case Started, Ready, Stopped, Interrupted, StorageFailed, RunFailed, Panic, ShutdownFailed:
		return e.Area == "native" || e.Area == "server"
	case ListenFailed:
		return e.Area == "server"
	case DispatchFailed, ExportOpenFailed, ExportWriteFailed, ExportFinishFailed, VideoOpenFailed, VideoWriteFailed, VideoFinishFailed:
		return e.Area == "native"
	case uiError, uiRejection, uiRenderFailed:
		return e.Area == "editor"
	}
	return false
}

type state struct {
	Running bool     `json:"running"`
	Events  []event  `json:"events"`
	Reports schedule `json:"reports"`
}

type Log struct {
	mu          sync.Mutex
	root        *os.Root
	lock        *os.File
	data        state
	host        string
	destination string
	now         func() time.Time
	transport   http.RoundTripper
	owner       bool
	mountID     uint64
	wake        chan struct{}
	ready       bool
	cancel      context.CancelFunc
	generation  uint64
	stop        chan struct{}
	done        chan struct{}
	once        sync.Once
}

// Server records lifecycle and server failures only. No diagnostic management
// route or network delivery exists for HTTP clients, even on loopback.
func Server(dir string) *Log { return open(dir, "server", "", time.Now) }

// Native accepts a deployment setting from the host process, never the UI.
func Native(dir, origin string) *Log { return open(dir, "native", destinationHost(origin), time.Now) }

func open(dir, host, destination string, now func() time.Time) *Log {
	d := &Log{host: host, destination: destination, now: now, wake: make(chan struct{}, 1), stop: make(chan struct{})}
	d.data.Reports.Period = retentionDays
	if dir == "" || os.MkdirAll(dir, 0700) != nil {
		return d
	}
	base, err := os.OpenRoot(dir)
	if err != nil {
		return d
	}
	defer base.Close()
	if err = base.Mkdir("diagnostics", 0700); err != nil && !os.IsExist(err) {
		return d
	}
	info, err := base.Lstat("diagnostics")
	if err != nil || !info.IsDir() || !private(info) {
		return d
	}
	root, err := base.OpenRoot("diagnostics")
	if err != nil {
		return d
	}
	d.root = root
	if !d.init() {
		d.release()
		return d
	}
	d.done = make(chan struct{})
	go d.maintain()
	return d
}

func private(info os.FileInfo) bool {
	// On Windows file permissions inherit the OS user's profile ACL.
	return runtime.GOOS == "windows" || info.Mode().Perm()&0077 == 0
}

func (d *Log) regular(name string) bool {
	f, err := d.root.Lstat(name)
	return os.IsNotExist(err) || err == nil && f.Mode().IsRegular() && private(f)
}

func (d *Log) init() bool {
	if !d.regular(".lock") {
		return false
	}
	f, err := d.root.OpenFile(".lock", os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return false
	}
	d.lock = f
	if !exclusive(f) || !d.regular(journal) || !d.regular(temporary) {
		return false
	}
	if err = d.root.Remove(temporary); err != nil && !os.IsNotExist(err) {
		return false
	}
	now := d.now().UTC()
	f, err = d.root.Open(journal)
	if err == nil {
		raw, readErr := io.ReadAll(io.LimitReader(f, maxBytes+1))
		_ = f.Close()
		if readErr != nil {
			return false
		}
		var s state
		if len(raw) <= maxBytes && json.Unmarshal(raw, &s) == nil && len(s.Events) <= maxEvents {
			// Reject injected fields, duplicate keys, partial writes and old
			// formats. Never resume consent from a damaged file.
			canonical, _ := json.Marshal(s)
			if bytes.Equal(canonical, raw) && !slices.ContainsFunc(s.Events, func(e event) bool { return !e.valid() }) {
				d.data = s
			}
		}
	} else if !os.IsNotExist(err) {
		return false
	}
	d.data.Reports.validate(d.destination, now)
	d.prune(now)
	if d.data.Running {
		d.add(event{At: now.Truncate(time.Second), Code: Interrupted, Area: d.host})
	}
	d.data.Running = true
	d.add(event{At: now.Truncate(time.Second), Code: Started, Area: d.host})
	return d.save()
}

func (d *Log) release() {
	if d.lock != nil {
		_ = d.lock.Close()
	}
	if d.root != nil {
		_ = d.root.Close()
		d.root = nil
	}
}

func (d *Log) prune(now time.Time) bool {
	n := len(d.data.Events)
	start := now.Add(-retention)
	d.data.Events = slices.DeleteFunc(d.data.Events, func(e event) bool { return !e.At.After(start) || e.At.After(now) })
	s := &d.data.Reports
	if !s.Last.IsZero() && !s.Last.After(start) {
		s.Last = time.Time{}
		s.Failed = false
		return true
	}
	return len(d.data.Events) != n
}

func (d *Log) add(e event) {
	if len(d.data.Events) == maxEvents {
		d.data.Events = slices.Delete(d.data.Events, 0, 1)
	}
	d.data.Events = append(d.data.Events, e)
}

// One bounded snapshot keeps consent, the reporting window and events in a
// single transaction. A killed writer leaves either the old or new journal.
// No filesystem calls occur on successful API requests.
func (d *Log) save() bool {
	raw, err := json.Marshal(d.data)
	if err != nil || len(raw) > maxBytes {
		return false
	}
	f, err := d.root.OpenFile(temporary, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return false
	}
	if _, err = f.Write(raw); err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil || closeErr != nil || d.root.Rename(temporary, journal) != nil {
		_ = d.root.Remove(temporary)
		return false
	}
	if dir, err := d.root.Open("."); err == nil {
		_ = dir.Sync()
		_ = dir.Close()
	}
	return true
}

// Stop recording and sending if private storage is no longer usable.
func (d *Log) persist() bool { return d.commit(false) }

// If a privacy change cannot be saved, try to remove the previous snapshot so
// cancellation or a clear operation never reactivates a stale report on restart.
func (d *Log) commit(eraseOnFailure bool) bool {
	if d.root == nil {
		return false
	}
	if d.save() {
		return true
	}
	d.cancelSend()
	if eraseOnFailure {
		_ = d.root.Remove(journal)
	}
	d.release()
	return false
}

func (d *Log) Record(code Code) {
	if d == nil {
		return
	}
	d.record(code, d.host, 0)
}

func (d *Log) record(code Code, area string, status int) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.root == nil {
		return false
	}
	now := d.now().UTC()
	e := event{now.Truncate(time.Second), code, area, status}
	switch code {
	case uiError, uiRejection, uiRenderFailed, DispatchFailed, ExportOpenFailed, ExportWriteFailed, ExportFinishFailed, VideoOpenFailed, VideoWriteFailed, VideoFinishFailed:
		if !d.owner {
			return false
		}
	}
	if !e.valid() {
		return false
	}
	d.prune(now)
	// Collapse storms of identical errors without growing a separate cache.
	for i := len(d.data.Events) - 1; i >= 0; i-- {
		old := d.data.Events[i]
		if now.Sub(old.At) >= time.Minute {
			break
		}
		if old.Code == code && old.Area == area && old.Status == status && code != Ready {
			return true
		}
	}
	d.add(e)
	if code == Ready {
		d.ready = true
		d.checkDue(now)
	}
	return d.persist()
}

// Short editing sessions should also process a due report after startup.
func (d *Log) checkDue(now time.Time) {
	s := d.data.Reports
	if d.ready && d.owner && s.Host != "" && !now.Before(s.next()) {
		select {
		case d.wake <- struct{}{}:
		default:
		}
	}
}

func (d *Log) maintain() {
	defer close(d.done)
	ticker := time.NewTicker(15 * time.Minute)
	defer ticker.Stop()
	for {
		select {
		case <-d.stop:
			return
		case <-d.wake:
			d.tick()
		case <-ticker.C:
			d.tick()
		}
	}
}

// End may be deferred around the application run loop. The original failure
// still terminates the process, but its details never enter diagnostics.
func (d *Log) End() {
	if v := recover(); v != nil {
		d.Record(Panic)
		d.Close()
		panic(v)
	}
	d.Close()
}

func (d *Log) Close() {
	d.once.Do(func() {
		d.mu.Lock()
		close(d.stop)
		d.cancelSend()
		if d.root != nil {
			now := d.now().UTC()
			d.prune(now)
			d.add(event{At: now.Truncate(time.Second), Code: Stopped, Area: d.host})
			d.data.Running = false
			d.save()
			d.release()
		}
		d.mu.Unlock()
		if d.done != nil {
			<-d.done
		}
	})
}
