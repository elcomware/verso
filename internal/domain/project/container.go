package project

// Container keeps an explicitly created group even when it has no descendants.
// A container never takes a layer slot or contributes artwork to the page.
type Container struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Parent string `json:"parent,omitempty"`
	Layout string `json:"layout,omitempty"`
	Gap    *int   `json:"gap,omitempty"`
	Align  string `json:"align,omitempty"`
}

// Seed the layer path index with explicit groups. A layer may introduce its own
// implicit groups, but a registered group's parent and name must always agree.
func (p Page) registerContainers(index map[string]folderEntry) bool {
	if len(p.Containers) > 64 {
		return false
	}
	for _, c := range p.Containers {
		if !validFolder(c.ID, c.Name) || (c.Layout != "" && c.Layout != "row" && c.Layout != "column") ||
			(c.Gap != nil && (*c.Gap < 0 || *c.Gap > 240)) ||
			(c.Align != "" && c.Align != "start" && c.Align != "center" && c.Align != "end") ||
			(c.Layout == "" && (c.Gap != nil || c.Align != "")) {
			return false
		}
		if _, exists := index[c.ID]; exists {
			return false
		}
		index[c.ID] = folderEntry{c.Name, c.Parent}
	}

	// Check after indexing so child-first order is valid. Bounding each walk
	// rejects cycles and ensures even empty branches stay within the depth limit.
	for _, c := range p.Containers {
		parent := c.Parent
		for depth := 1; parent != ""; depth++ {
			folder, ok := index[parent]
			if !ok || depth >= maxFolderDepth {
				return false
			}
			parent = folder.parent
		}
	}
	return true
}
