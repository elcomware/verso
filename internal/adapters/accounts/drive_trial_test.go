//go:build drivetrial && !commercial

package accounts

import "testing"

func TestPrivateGoogleDriveTrial(t *testing.T) {
	if len(catalogue) != 0 {
		t.Fatal("trial contains private assets")
	}
	if _, err := NewWithArchive(nil, nil, "", "private.zip"); err == nil || err.Error() != "the test helper cannot open a private archive" {
		t.Fatal("trial attempted to load a private archive")
	}
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "true")
	t.Setenv("STUDIO_GOOGLE_TEST_PLAN", "mini")
	testGoogleLocalAcrossStudioAndAccounts(t, true)
}
