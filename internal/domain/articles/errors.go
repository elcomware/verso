package articles

import "errors"

// These classify editorial errors. The HTTP adapter owns response text and status.
var (
	ErrInvalid  = errors.New("invalid article")
	ErrContent  = errors.New("invalid article content")
	ErrSchedule = errors.New("invalid publication schedule")
	ErrSite     = errors.New("invalid site address")
	ErrApproval = errors.New("missing or invalid approver")
	ErrReceipt  = errors.New("invalid publication receipt")
	ErrConflict = errors.New("article revision or state conflict")
)
