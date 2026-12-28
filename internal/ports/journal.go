package ports

import "github.com/elcomware/verso/internal/domain/telemetry"

// EventRecorder accepts only fixed codes, never project contents.
type EventRecorder interface {
	Record(telemetry.Code)
}
