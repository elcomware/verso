//go:build linux || darwin

package packmedia

import "golang.org/x/sys/unix"

func available(dir string) int64 {
	var s unix.Statfs_t
	if unix.Statfs(dir, &s) != nil {
		return -1
	}
	return int64(s.Bavail) * int64(s.Bsize)
}
