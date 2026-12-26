//go:build !server

package main

import "runtime"

const deviceName = runtime.GOOS
