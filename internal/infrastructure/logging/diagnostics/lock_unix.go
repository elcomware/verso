//go:build unix

package diagnostics

import (
	"os"
	"syscall"
)

func exclusive(f *os.File) bool {
	return syscall.Flock(int(f.Fd()), syscall.LOCK_NB|syscall.LOCK_EX) == nil
}
