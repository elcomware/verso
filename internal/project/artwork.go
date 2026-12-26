package project

// Artwork is only stored after the user chooses an adjustable background.
// Existing projects keep their original renderer and palette.
type Artwork struct {
	Base  Treatment            `json:"base"`
	Sizes map[string]Treatment `json:"sizes,omitempty"`
}
type Treatment struct {
	Material  string  `json:"material,omitempty"`
	Depth     int     `json:"depth,omitempty"`
	Skew      int     `json:"skew"`
	Anchor    string  `json:"anchor"`
	Role      string  `json:"role"`
	Seed      int     `json:"seed"`
	Intensity int     `json:"intensity"`
	Mask      int     `json:"mask"`
	Scale     float64 `json:"scale"`
	Overlay   float64 `json:"overlay"`
}

func (a Artwork) valid() bool {
	if !a.Base.valid() {
		return false
	}
	for size, setting := range a.Sizes {
		switch size {
		case "portrait", "square", "story", "wide", "landscape", "pin", "cover":
		default:
			return false
		}
		if !setting.valid() {
			return false
		}
	}
	return true
}
func (t Treatment) valid() bool {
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
