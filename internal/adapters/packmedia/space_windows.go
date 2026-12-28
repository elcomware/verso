package packmedia

import "golang.org/x/sys/windows"

func available(dir string) int64 {
	var free uint64
	p, e := windows.UTF16PtrFromString(dir)
	if e != nil || windows.GetDiskFreeSpaceEx(p, &free, nil, nil) != nil {
		return -1
	}
	return int64(free)
}
