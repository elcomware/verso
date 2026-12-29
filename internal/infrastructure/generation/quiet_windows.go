package generation

import (
	"os/exec"
	"syscall"
)

// Do not flash a console window behind the desktop app.
func quiet(c *exec.Cmd) { c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true} }
