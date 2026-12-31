//go:build server || android || ios

package host

import (
	"database/sql"
	"net/http"
)

// A web client must never see or choose directories on the host.
func mountDeviceLibrary(*http.ServeMux, string, *sql.DB) {}
