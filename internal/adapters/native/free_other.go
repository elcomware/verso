//go:build !linux && !darwin && !windows

package native

import "errors"

func spaceAt(string) (int64, error) { return 0, errors.New("unsupported volume") }
