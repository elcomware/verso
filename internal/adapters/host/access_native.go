//go:build !server

package host

import "runtime"

const deviceName = runtime.GOOS
