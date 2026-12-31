package ports

import "time"

// DeviceSession is the display-only projection of one active account session.
type DeviceSession struct {
	Device    string    `json:"device"`
	Current   bool      `json:"current"`
	ExpiresAt time.Time `json:"expiresAt"`
}
