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
	Kind        string       `json:"kind"`
	Rows        []ChartEntry `json:"rows,omitempty"`
	Note        string       `json:"note"`
	Layout      string       `json:"layout,omitempty"`
	Values      *bool        `json:"values,omitempty"`
	Grid        *bool        `json:"grid,omitempty"`
	Shape       string       `json:"shape,omitempty"`
	Label       string       `json:"label"`
	From        string       `json:"from,omitempty"`
	FromPort    string       `json:"fromPort,omitempty"`
	ToPort      string       `json:"toPort,omitempty"`
	AvoidShapes *bool        `json:"avoidShapes,omitempty"`
	LineWidth   *float64     `json:"lineWidth,omitempty"`
	LineStyle   string       `json:"lineStyle,omitempty"`
	LabelSize   *float64     `json:"labelSize,omitempty"`
	ShowLabels  *bool        `json:"showLabels,omitempty"`
	AxisTicks   *bool        `json:"axisTicks,omitempty"`
	AxisMax     *float64     `json:"axisMax,omitempty"`
	To          string       `json:"to,omitempty"`
	Path        string       `json:"path,omitempty"`
	Arrow       string       `json:"arrow,omitempty"`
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
	if g.Kind != "connector" && (g.FromPort != "" || g.ToPort != "" || g.AvoidShapes != nil || g.LineWidth != nil || g.LineStyle != "") {
		return false
	}
	if g.Kind != "chart" && (g.Rows != nil || g.ShowLabels != nil || g.AxisTicks != nil || g.AxisMax != nil) {
		return false
	}
	if g.LabelSize != nil && (!(*g.LabelSize >= 8 && *g.LabelSize <= 64) || g.Kind == "block") {
		return false
	}
	switch g.Kind {
	case "block":
		return slices.Contains([]string{"terminal", "process", "decision", "data", "note"}, g.Shape)
	case "connector":
		node := func(id string) bool {
			return slices.ContainsFunc(layers, func(v Layer) bool { return v.ID == id && v.Visual != nil && v.Visual.Kind == "block" })
		}
		port := func(p string) bool { return slices.Contains([]string{"", "top", "right", "bottom", "left"}, p) }
		bounded := func(v *float64, lo, hi float64) bool { return v == nil || (*v >= lo && *v <= hi) }
		return bounded(g.LineWidth, 1, 24) && bounded(g.LabelSize, 8, 64) && slices.Contains([]string{"", "solid", "dashed", "dotted"}, g.LineStyle) && port(g.FromPort) && port(g.ToPort) && g.From != g.To && node(g.From) && node(g.To) && (g.Path == "elbow" || g.Path == "direct") && slices.Contains([]string{"end", "both", "none"}, g.Arrow)
	case "chart":
		if len(g.Rows) < 1 || len(g.Rows) > 12 || g.Values == nil || g.Grid == nil || !(g.Layout == "bars" || g.Layout == "columns") {
			return false
		}
		if g.AxisMax != nil && !(*g.AxisMax >= 1 && *g.AxisMax <= 1e9) {
			return false
		}
		for _, row := range g.Rows {
			if strings.TrimSpace(row.Label) == "" || len(row.Label) > 160 || !chartInk.MatchString(row.Colour) || row.Value == nil || !(*row.Value >= 0 && *row.Value <= 1e9) || (g.AxisMax != nil && *row.Value > *g.AxisMax) {
				return false
			}
		}
		return true
	}
	return false
}
