//go:build !drivetrial || commercial

package accounts

const localTrialBuild = false

// The regular Google login trial is Free. Paid plans require the provider.
func googleTrial(*status) {}
