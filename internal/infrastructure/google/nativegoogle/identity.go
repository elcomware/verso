// Package nativegoogle provides a local, installation-bound Google sign-in.
package nativegoogle

import "time"

// Identity comes from the provider, never from user-supplied profile fields.
// Only an explicit Drive grant returns an access token to the trusted Go bridge.
// Do not persist the grant or send this structure to the webview.
type Identity struct {
	Subject     string    `json:"-"`
	Email       string    `json:"-"`
	Name        string    `json:"-"`
	AccessToken string    `json:"-"`
	ExpiresAt   time.Time `json:"-"`
}
