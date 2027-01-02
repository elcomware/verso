package native

import "golang.org/x/sys/windows"

func volumeAt(path string) (volumeSpace, error) {
	p, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return volumeSpace{}, err
	}
	var available, capacity uint64
	if err = windows.GetDiskFreeSpaceEx(p, &available, &capacity, nil); err != nil {
		return volumeSpace{}, err
	}
	return measuredVolume(available, capacity, 1)
}
