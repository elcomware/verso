package project

import (
	"regexp"
	"strconv"
)

var customSize = regexp.MustCompile(`^custom-([1-9][0-9]{2,3})x([1-9][0-9]{2,3})$`)

// Matches the browser's bounded custom format identifiers, including artwork overrides.
func validFormat(value string) bool {
	switch value {
	case "portrait", "square", "story", "wide", "landscape", "pin", "cover":
		return true
	}
	match := customSize.FindStringSubmatch(value)
	if match == nil {
		return false
	}
	w, _ := strconv.Atoi(match[1])
	h, _ := strconv.Atoi(match[2])
	return w >= 128 && h >= 128 && w <= 4096 && h <= 4096 && w <= h*4 && h <= w*4
}
