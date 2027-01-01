package project

import "regexp"

// Workspace files have opaque content IDs. Project data never names a file,
// remote font URL or unrestricted CSS family.
var localTypeface = regexp.MustCompile(`^StudioFont_[a-f0-9]{32}$`)

// ValidTypeface accepts a bundled family or the ID of a workspace typeface.
// A missing file may be restored on the destination device.
func ValidTypeface(face string) bool {
	switch face {
	case "Inter", "DM", "Montserrat", "Manrope", "SpaceGrotesk", "Narrow",
		"PlayfairDisplay", "CormorantGaramond", "LiberationSerif", "Display", "Fraunces", "Caveat", "Mono",
		"CinzelDecorative", "GreatVibes", "Parisienne", "Prata", "Marcellus", "DMSerifDisplay",
		"BebasNeue", "Unbounded", "BricolageGrotesque":
		return true
	}
	return localTypeface.MatchString(face)
}
