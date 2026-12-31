package ports

import "time"

// DeviceSession describes an active session. Ref identifies a revocation target
// for the current caller only. It is never a session credential.
type DeviceSession struct {
	Ref       string    `json:"ref,omitempty"`
	Device    string    `json:"device"`
	Current   bool      `json:"current"`
	ExpiresAt time.Time `json:"expiresAt"`
}
