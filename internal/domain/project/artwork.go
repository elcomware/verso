package project

import "strings"

// Artwork is only stored after the user chooses an adjustable background.
// Existing projects keep their original renderer and palette.
type Artwork struct {
	Base  Treatment            `json:"base"`
	Sizes map[string]Treatment `json:"sizes,omitempty"`
}

// Parts are sparse. Untouched plates keep the original drawing path.
type ArtworkPart struct {
	X       int    `json:"x"`
	Y       int    `json:"y"`
	Scale   int    `json:"scale"`
	Angle   int    `json:"angle"`
	Opacity int    `json:"opacity"`
	Mask    string `json:"mask"`
}

// Persisted style IDs and the number of editable objects in each drawing.
// Keep in sync with frontend/src/artParts.ts.
var partCounts = map[string]int{
	"6": 4, "7": 32, "8": 8, "9": 3, "10": 6, "11": 5,
	"13": 4, "14": 19, "15": 4, "16": 5, "17": 7, "18": 34,
}

func (part ArtworkPart) valid(key string) bool {
	style, digits, ok := strings.Cut(key, "/")
	if !ok || len(digits) < 1 || len(digits) > 2 || (len(digits) == 2 && digits[0] == '0') {
		return false
	}
	index := 0
	for _, n := range digits {
		if n < '0' || n > '9' {
			return false
		}
		index = index*10 + int(n-'0')
	}
	switch part.Mask {
	case "none", "circle", "diamond", "arch":
	default:
		return false
	}
	return index < partCounts[style] && part.X >= -75 && part.X <= 75 && part.Y >= -75 && part.Y <= 75 &&
		part.Scale >= 25 && part.Scale <= 200 && part.Angle >= -180 && part.Angle <= 180 && part.Opacity >= 0 && part.Opacity <= 100
}

type Treatment struct {
	Parts     map[string]ArtworkPart `json:"parts,omitempty"`
	Material  string                 `json:"material,omitempty"`
	Depth     int                    `json:"depth,omitempty"`
	Skew      int                    `json:"skew"`
	Anchor    string                 `json:"anchor"`
	Role      string                 `json:"role"`
	Seed      int                    `json:"seed"`
	Intensity int                    `json:"intensity"`
	Mask      int                    `json:"mask"`
	Scale     float64                `json:"scale"`
	Overlay   float64                `json:"overlay"`
}

func (a Artwork) valid() bool {
	if !a.Base.valid() {
		return false
	}
	for size, setting := range a.Sizes {
		if !validFormat(size) || !setting.valid() {
			return false
		}
	}
	return true
}
func (t Treatment) valid() bool {
	for key, part := range t.Parts {
		if !part.valid(key) {
			return false
		}
	}
	switch t.Material {
	case "", "auto", "plain", "paper", "linen", "steel":
	default:
		return false
	}
	if t.Depth < 0 || t.Depth > 100 {
		return false
	}
	switch t.Anchor {
	case "top-left", "top-right", "bottom-left", "bottom-right":
	default:
		return false
	}
	if t.Role != "accent" && t.Role != "ink" && t.Role != "paper" {
		return false
	}
	return t.Skew >= -24 && t.Skew <= 24 && t.Seed >= 0 && t.Seed <= 9999 && t.Mask >= 0 && t.Mask <= 100 && t.Intensity >= 0 && t.Intensity <= 100 && t.Scale >= 50 && t.Scale <= 160 && t.Overlay >= 0 && t.Overlay <= 100
}
