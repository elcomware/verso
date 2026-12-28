//go:build studio_no_google || (android && !cgo) || (ios && (!cgo || !studiogoogle))

package nativegoogle

func Enabled() bool { return false }

func Begin(bool) (string, *Pending, error) { return "", nil, errUnavailable }
