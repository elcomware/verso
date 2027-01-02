//go:build linux || darwin

package native

import "golang.org/x/sys/unix"

func volumeAt(path string) (volumeSpace, error) {
	var stat unix.Statfs_t
	if err := unix.Statfs(path, &stat); err != nil {
		return volumeSpace{}, err
	}
	return measuredVolume(uint64(stat.Bavail), uint64(stat.Blocks), uint64(stat.Bsize))
}
