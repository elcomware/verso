package project

import (
	"strings"
	"unicode"
)

type OutlineGroup struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// Paths are consistent identities, not a second page order.
func validPageGroups(pages []Page, schema int) bool {
	type identity struct{ name, parent string }
	groups := map[string]identity{}
	for _, page := range pages {
		path := page.OutlineGroups
		if path == nil {
			continue
		}
		if schema != 2 || len(path) == 0 || len(path) > 4 {
			return false
		}
		seen := map[string]bool{}
		parent := ""
		for _, g := range path {
			if !ValidID(g.ID) || strings.TrimSpace(g.Name) != g.Name || g.Name == "" || len(g.Name) > 80 || strings.IndexFunc(g.Name, unicode.IsControl) >= 0 || seen[g.ID] {
				return false
			}
			value := identity{g.Name, parent}
			if previous, ok := groups[g.ID]; ok && previous != value {
				return false
			}
			groups[g.ID] = value
			seen[g.ID] = true
			parent += "/" + g.ID
		}
	}
	return true
}
