// Package telemetry defines the closed vocabulary for local diagnostics.
// Paths, free-form messages and user content cannot be valid event fields.
package telemetry

import "time"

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
	UIError            Code = "ui.error"
	UIRejection        Code = "ui.rejection"
	UIRenderFailed     Code = "ui.render_failed"
	RequestFailed      Code = "request.failed"
	RequestPanic       Code = "request.panic"
)

type Event struct {
	At     time.Time `json:"at"`
	Code   Code      `json:"code"`
	Area   string    `json:"area"`
	Status int       `json:"status,omitempty"`
}

func (e Event) Valid() bool {
	if e.At.IsZero() || e.At.Location() != time.UTC || e.At.Nanosecond() != 0 {
		return false
	}
	if e.Code == RequestFailed || e.Code == RequestPanic {
		switch e.Area {
		case "projects", "articles", "media", "planner", "library", "api":
			return e.Status >= 400 && e.Status <= 599 && (e.Code != RequestPanic || e.Status == 500)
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
	}
	if e.Code.Editor() {
		return e.Area == "editor"
	}
	return e.Code.OwnerOnly() && e.Area == "native"
}

// Editor reports whether a code may originate in the editor IPC channel.
func (c Code) Editor() bool {
	return c == UIError || c == UIRejection || c == UIRenderFailed
}

// OwnerOnly restricts editor and export failures to the personal workspace.
func (c Code) OwnerOnly() bool {
	switch c {
	case DispatchFailed, ExportOpenFailed, ExportWriteFailed, ExportFinishFailed, VideoOpenFailed, VideoWriteFailed, VideoFinishFailed:
		return true
	}
	return c.Editor()
}
