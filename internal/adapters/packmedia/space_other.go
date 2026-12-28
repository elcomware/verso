//go:build !linux && !darwin && !windows

package packmedia

func available(string) int64 { return -1 }
