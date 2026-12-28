package telemetry_test

import (
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/telemetry"
)

func TestClosedVocabulary(t *testing.T) {
	now := time.Date(2026, 12, 28, 0, 0, 0, 0, time.UTC)
	for _, tc := range []struct {
		code   telemetry.Code
		area   string
		status int
		valid  bool
	}{
		{telemetry.ListenFailed, "server", 0, true},
		{telemetry.ListenFailed, "native", 0, false},
		{telemetry.UIError, "editor", 0, true},
		{telemetry.UIError, "native", 0, false},
		{telemetry.ExportOpenFailed, "native", 0, true},
		{telemetry.ExportOpenFailed, "server", 0, false},
		{telemetry.RequestPanic, "projects", 500, true},
		{telemetry.RequestPanic, "projects", 409, false},
		{telemetry.RequestFailed, "media", 403, true},
		{telemetry.RequestFailed, "/api/media/path", 403, false},
		{telemetry.Ready, "server", 200, false},
		{"unknown", "native", 0, false},
	} {
		event := telemetry.Event{At: now, Code: tc.code, Area: tc.area, Status: tc.status}
		if event.Valid() != tc.valid {
			t.Errorf("unexpected validation for %+v", event)
		}
		event.At = now.Add(time.Nanosecond)
		if event.Valid() {
			t.Fatal("accepted sub-second time")
		}
	}
}
