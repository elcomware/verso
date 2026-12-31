package project

import "strings"

func validContentType(value string) bool {
	switch value {
	case "", "poster", "carousel", "diagram", "infographic", "video", "mockup":
		return true
	}
	return false
}

// Category is library metadata. It never controls access or publishing.
// Keep legacy inference in sync with features/projects/category.ts. A video
// conversion takes precedence over the source poster or carousel.
func (p Project) Category() string {
	if p.VideoProject {
		return "video"
	}
	for _, page := range p.Pages {
		if page.Timing != nil && page.Timing.Source != nil {
			return "video"
		}
	}
	if p.ContentType != "" && p.ContentType != "poster" {
		return p.ContentType
	}
	if len(p.Pages) == 0 {
		return "poster"
	}
	first := p.Pages[0]
	if first.Edition == "film" || first.Edition == "running" || strings.HasPrefix(first.Edition, "motion-") {
		return "video"
	}
	if len(p.Pages) > 1 {
		return "carousel"
	}
	if p.ContentType == "poster" {
		return "poster"
	}
	// Older editors did not save an explicit category. Recognise the stable
	// layer IDs of diagrams, guided graphics, agent output and sector packs.
	has := make(map[string]bool, len(first.Layers))
	for _, l := range first.Layers {
		has[l.ID] = true
		if strings.HasPrefix(l.ID, "Map-") &&
			(l.Name == "Index" || l.Name == "Example" || l.Name == "Number" && l.EN == "01") {
			return "infographic"
		}
	}
	switch {
	case has["Category"] && has["Header-rule"], has["connector"] && has["node-1"], has["Map-1"]:
		return "diagram"
	case has["Type"] && has["Footer-rule"], has["Step-0"] && has["Detail-0"], has["step-1"] && has["note-1"]:
		return "infographic"
	}
	return "poster"
}
