//go:build studio_no_google || !android || !cgo

package nativegoogle

// SignedOut is a no-op where Google account selection is managed by the
// user's browser. Never clear browser cookies or sign out other applications.
func SignedOut() {}
