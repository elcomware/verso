//go:build drivetrial && !commercial

package accounts

import (
	"os"

	"github.com/elcomware/verso/internal/domain/plans"
)

// Never distribute the private catalogue inside a local test host.
var catalogue []byte

const localTrialBuild = true

// The private SS5 test host can issue a session-length Mini sandbox trial.
// The caller already verified a Google identity on the isolated loopback
// service. Regular account servers and the shipping product never call this.
func googleTrial(st *status) {
	if !st.GoogleOnly || !st.Sandbox || st.AccountID == "" || st.SessionExpiresAt.IsZero() ||
		os.Getenv("STUDIO_FREEMIUS_SANDBOX") != "true" || os.Getenv("STUDIO_GOOGLE_TEST_PLAN") != "mini" {
		return
	}
	st.Tier = plans.Mini
	st.Configured, st.Activated = true, true
	expiry := st.SessionExpiresAt
	st.ExpiresAt = &expiry
}
