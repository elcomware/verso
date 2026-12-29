// Package logging selects the deployment's diagnostics journal.
package logging

import (
	"errors"
	"os"

	"github.com/elcomware/verso/internal/infrastructure/logging/diagnostics"
	"github.com/elcomware/verso/internal/ports/hosting"
)

// New always returns a usable journal on success. Off mode retains the
// HTTP panic shield without opening files or starting a worker.
// Delivery is native-only and still requires explicit personal consent.
// A malformed deployment setting never enables another mode or destination.
func New(dir string, native bool) (hosting.Journal, error) {
	switch os.Getenv("STUDIO_LOG_MODE") {
	case "off":
		return diagnostics.Disabled(), nil
	case "", "file":
	default:
		return nil, errors.New("STUDIO_LOG_MODE must be file or off")
	}
	if !native {
		return diagnostics.Server(dir), nil
	}
	origin := os.Getenv("STUDIO_DIAGNOSTICS_ORIGIN")
	if origin != "" && !diagnostics.ValidOrigin(origin) {
		return nil, errors.New("invalid STUDIO_DIAGNOSTICS_ORIGIN")
	}
	return diagnostics.Native(dir, origin), nil
}
