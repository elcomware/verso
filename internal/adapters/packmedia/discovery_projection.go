package packmedia

import "slices"

// Catalogue discovery is intentionally not storage inventory. It does not query
// installations, pins, project names, original bytes, or licence grants.
// The owner route retains all actual preview/use/install checks.
type discoveryOriginal struct {
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	French     string   `json:"french"`
	Mime       string   `json:"mime"`
	Digest     string   `json:"digest"`
	Category   string   `json:"category,omitempty"`
	CategoryFr string   `json:"categoryFr,omitempty"`
	Tags       []string `json:"tags,omitempty"`
}
type discoveryRelease struct {
	ID       string              `json:"id"`
	Revision string              `json:"revision"`
	Version  int                 `json:"version"`
	Name     string              `json:"name"`
	French   string              `json:"french"`
	Origin   string              `json:"origin"`
	Rights   string              `json:"rights"`
	RightsFr string              `json:"rightsFr"`
	Items    []discoveryOriginal `json:"items"`
}
type discoveryInventory struct {
	Packs   []discoveryRelease `json:"packs"`
	Invalid bool               `json:"invalid"`
}

func (s *store) discoveryProjection() discoveryInventory {
	out := discoveryInventory{Packs: []discoveryRelease{}, Invalid: s.invalid}
	for _, p := range s.packs {
		// Archived versions deliberately have no reader. Never turn an old
		// local download into a current catalogue offer.
		if p.read == nil {
			continue
		}
		origin := "signed"
		if p.ID == "studio-paper" {
			origin = "bundled"
		}
		d := discoveryRelease{ID: p.ID, Revision: p.revision, Version: p.Version, Name: p.Name, French: p.French,
			Origin: origin, Rights: p.Rights, RightsFr: p.RightsFr, Items: []discoveryOriginal{}}
		for _, a := range p.Items {
			d.Items = append(d.Items, discoveryOriginal{ID: a.ID, Name: a.Name, French: a.French, Mime: a.Mime, Digest: a.Digest,
				Category: a.Category, CategoryFr: a.CategoryFr, Tags: slices.Clone(a.Tags)})
		}
		out.Packs = append(out.Packs, d)
	}
	slices.SortFunc(out.Packs, func(a, b discoveryRelease) int {
		if a.ID == b.ID {
			return 0
		}
		if a.ID == "studio-paper" || b.ID != "studio-paper" && a.ID < b.ID {
			return -1
		}
		return 1
	})
	return out
}
