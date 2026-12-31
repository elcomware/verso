//go:build (!linux || android) && !server

package host

// The other Wails hosts use the supplied window title directly.
func setDesktopDisplayName(string) {}
