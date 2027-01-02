//go:build !linux && !darwin && !windows

package native

import "errors"

func volumeAt(string) (volumeSpace, error) { return volumeSpace{}, errors.New("unsupported volume") }
