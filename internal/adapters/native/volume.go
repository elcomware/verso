package native

import "errors"

// Volume capacity and available bytes are distinct from measured workspace
// file lengths. Report the OS-visible logical volume, not physical drives.
type volumeSpace struct {
	Available int64
	Capacity  int64
}

func measuredVolume(available, capacity, block uint64) (volumeSpace, error) {
	const maxSafe = uint64(1<<53 - 1) // exact in both JSON and the JS client
	if block == 0 || capacity == 0 || available > capacity || capacity > maxSafe/block {
		return volumeSpace{}, errors.New("volume measurement unavailable")
	}
	return volumeSpace{Available: int64(available * block), Capacity: int64(capacity * block)}, nil
}

func spaceAt(path string) (int64, error) {
	volume, err := volumeAt(path)
	return volume.Available, err
}
