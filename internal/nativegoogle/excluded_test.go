//go:build studio_no_google

package nativegoogle

import "testing"

func TestGoogleExcluded(t *testing.T) {
	t.Setenv("STUDIO_GOOGLE_DESKTOP_CLIENT_ID", "test-id.apps.googleusercontent.com")
	if Enabled() {
		t.Fatal("excluded provider enabled by runtime configuration")
	}
	for _, drive := range []bool{false, true} {
		if address, p, err := Begin(drive); err == nil || p != nil || address != "" {
			t.Fatal("excluded provider started")
		}
	}
	var pending *Pending
	if account, done, err := pending.Poll(); !done || err == nil || account != (Identity{}) {
		t.Fatal("excluded provider returned an identity")
	}
	pending.Cancel()
	SignedOut()
}
