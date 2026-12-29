package articles

type CoverBounds struct {
	X int `json:"x"`
	Y int `json:"y"`
	W int `json:"w"`
	H int `json:"h"`
}

func (c *BookCover) validPlacement() bool {
	if code := c.ISBN; code != "" {
		if len(code) != 13 || (code[:3] != "978" && (code[:3] != "979" || code[3] == '0')) {
			return false
		}
		sum := 0
		for i, d := range code {
			if d < '0' || d > '9' {
				return false
			}
			sum += int(d-'0') * (1 + 2*(i%2))
		}
		if sum%10 != 0 {
			return false
		}
	}
	for key, b := range c.Positions {
		switch key {
		case "title", "subtitle", "byline", "graphic", "spineTitle", "spineAuthor", "backTitle", "blurb", "publisher", "upperRule", "lowerRule":
		case "isbn":
			if b.W != 28 || b.H != 16 {
				return false
			}
		default:
			return false
		}
		if b.X < 0 || b.Y < 0 || b.X >= 100 || b.Y >= 100 || b.W < 1 || b.H < 1 || b.W > 100-b.X || b.H > 100-b.Y {
			return false
		}
	}
	return true
}
