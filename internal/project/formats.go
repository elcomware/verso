package project

import "regexp"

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
	// customSize has already checked for three or four ASCII digits.
	pixels := func(digits string) int {
		n := 0
		for _, d := range digits {
			n = n*10 + int(d-'0')
		}
		return n
	}
	w, h := pixels(match[1]), pixels(match[2])
	return w >= 128 && h >= 128 && w <= 4096 && h <= 4096 && w <= h*4 && h <= w*4
}
