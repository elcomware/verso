//go:build studio_no_google

package nativegoogle

import "errors"

// Keep the account bridge's type contract without linking a browser listener,
// Google endpoints, mobile bindings or provider exchange code.
var errUnavailable = errors.New("Google sign-in unavailable")

type Pending struct{}

func (*Pending) Poll() (Identity, bool, error) { return Identity{}, true, errUnavailable }
func (*Pending) Cancel()                       {}
