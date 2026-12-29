package hosting

import (
	"context"
	"net/http"

	"github.com/elcomware/verso/internal/ports"
)

// Journal records fixed event codes. Mount returns a function to revoke
// personal-workspace access. IPC marks trusted native requests only.
// Defer End directly to record and propagate a panic before closing.
type Journal interface {
	ports.EventRecorder
	IPC(context.Context) context.Context
	Mount(*http.ServeMux) func()
	Observe(http.Handler) http.Handler
	Close()
	End()
}
