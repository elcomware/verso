//go:build !windows

package generation

import "os/exec"

func quiet(*exec.Cmd) {}
