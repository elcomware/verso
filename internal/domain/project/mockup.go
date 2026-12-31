package project

import "slices"

type Prototype struct {
	Preset string `json:"preset"`
	Start  string `json:"start,omitempty"`
}

type Frame struct {
	Name   string `json:"name,omitempty"`
	Layout string `json:"layout,omitempty"`
	Gap    *int   `json:"gap,omitempty"`
}

type Interaction struct {
	Target string `json:"target,omitempty"`
	Alt    string `json:"alt,omitempty"`
	Role   string `json:"role,omitempty"`
	Pin    string `json:"pin,omitempty"`
	Hover  string `json:"hover,omitempty"`
}

// Drafts may refer to a deleted frame. Keep the link so undo can restore
// it. Never treat a target as a URL or accept it outside a mockup.
func (p Project) validPrototype() bool {
	m := p.Mockup
	if p.ContentType == "mockup" {
		if p.Schema != 2 || p.Category() != "mockup" || m == nil || !slices.Contains([]string{"website", "mobile", "desktop", "free"}, m.Preset) || (m.Start != "" && !ValidID(m.Start)) {
			return false
		}
	} else if m != nil {
		return false
	}
	for _, page := range p.Pages {
		if f := page.Frame; f != nil && (m == nil || len(f.Name) > 240 || !slices.Contains([]string{"", "free", "stack", "grid", "flow"}, f.Layout) || (f.Gap != nil && (*f.Gap < 0 || *f.Gap > 240))) {
			return false
		}
		for _, l := range page.Layers {
			if i := l.Interaction; i != nil && (m == nil || len(i.Alt) > 1024 || (i.Target != "" && !ValidID(i.Target)) ||
				!slices.Contains([]string{"", "heading", "paragraph", "section", "decorative"}, i.Role) ||
				!slices.Contains([]string{"", "scale", "left", "right", "stretch"}, i.Pin) ||
				!slices.Contains([]string{"", "lift", "dim"}, i.Hover)) {
				return false
			}
		}
	}
	return true
}
