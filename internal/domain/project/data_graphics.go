package project

import (
	"regexp"
	"slices"
	"strings"
)

type ChartEntry struct {
	Label  string   `json:"label"`
	Value  *float64 `json:"value"`
	Colour string   `json:"colour"`
}
type DataGraphic struct {
	Kind   string       `json:"kind"`
	Rows   []ChartEntry `json:"rows,omitempty"`
	Note   string       `json:"note"`
	Layout string       `json:"layout,omitempty"`
	Values *bool        `json:"values,omitempty"`
	Grid   *bool        `json:"grid,omitempty"`
	Shape  string       `json:"shape,omitempty"`
	Label  string       `json:"label"`
	From   string       `json:"from,omitempty"`
	To     string       `json:"to,omitempty"`
	Path   string       `json:"path,omitempty"`
	Arrow  string       `json:"arrow,omitempty"`
}

var chartInk = regexp.MustCompile("(?i)^#[0-9a-f]{6}$")

func (l Layer) validGraphic(layers []Layer) bool {
	g := l.Visual
	if g == nil {
		return true
	}
	if l.Kind != "box" || len(g.Label) > 240 || len(g.Note) > 500 {
		return false
	}
	if g.Kind != "chart" && g.Rows != nil {
		return false
	}
	switch g.Kind {
	case "block":
		return slices.Contains([]string{"terminal", "process", "decision", "data", "note"}, g.Shape)
	case "connector":
		node := func(id string) bool {
			return slices.ContainsFunc(layers, func(v Layer) bool { return v.ID == id && v.Visual != nil && v.Visual.Kind == "block" })
		}
		return g.From != g.To && node(g.From) && node(g.To) && (g.Path == "elbow" || g.Path == "direct") && slices.Contains([]string{"end", "both", "none"}, g.Arrow)
	case "chart":
		if len(g.Rows) < 1 || len(g.Rows) > 12 || g.Values == nil || g.Grid == nil || !(g.Layout == "bars" || g.Layout == "columns") {
			return false
		}
		for _, row := range g.Rows {
			if strings.TrimSpace(row.Label) == "" || len(row.Label) > 160 || !chartInk.MatchString(row.Colour) || row.Value == nil || !(*row.Value >= 0 && *row.Value <= 1e9) {
				return false
			}
		}
		return true
	}
	return false
}
