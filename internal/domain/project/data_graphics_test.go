package project

import (
	"encoding/json"
	"testing"
)

func TestDataGraphics(t *testing.T) {
	doc := designFixture(t)
	p := &doc.Pages[0]
	var layers []Layer
	err := json.Unmarshal([]byte(`[
 {"id":"begin","kind":"box","visual":{"kind":"block","shape":"terminal","label":"Begin"}},
 {"id":"end","kind":"box","visual":{"kind":"block","shape":"data","label":"Send"}},
 {"id":"link","kind":"box","visual":{"kind":"connector","from":"begin","to":"end","arrow":"both","path":"elbow","label":""}},
 {"id":"chart","kind":"box","visual":{"kind":"chart","layout":"bars","grid":false,"values":true,"rows":[{"label":"Baseline","value":0,"colour":"#AABBCC"}]}}
 ]`), &layers)
	if err != nil {
		t.Fatal(err)
	}
	p.Layers = append(p.Layers, layers...)
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	edge := layers[2].Visual
	for _, id := range []string{"missing", "begin", "chart"} {
		edge.To = id
		if err := doc.Validate(); err == nil {
			t.Errorf("invalid endpoint accepted %q", id)
		}
	}
	edge.To = "end"
	edge.FromPort, edge.ToPort = "right", "bottom"
	avoid := true
	edge.AvoidShapes = &avoid
	width, size := 2.0, 32.0
	edge.LineWidth, edge.LabelSize, edge.LineStyle = &width, &size, "dashed"
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	width = 0
	if err := doc.Validate(); err == nil {
		t.Error("invalid line width accepted")
	}
	width = 2
	size = 100
	if err := doc.Validate(); err == nil {
		t.Error("invalid label size accepted")
	}
	size = 32
	edge.LineStyle = "fake"
	if err := doc.Validate(); err == nil {
		t.Error("invalid line style accepted")
	}
	edge.LineStyle = "dashed"
	edge.FromPort = "near"
	if err := doc.Validate(); err == nil {
		t.Error("invalid connector port accepted")
	}
	edge.FromPort = ""
	edge.ToPort = ""
	edge.AvoidShapes = nil
	layers[0].Visual.AvoidShapes = &avoid
	if err := doc.Validate(); err == nil {
		t.Error("non-connector routing option accepted")
	}
	layers[0].Visual.AvoidShapes = nil
	blockSize := 16.0
	layers[0].Visual.LabelSize = &blockSize
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	blockSize = 65
	if err := doc.Validate(); err == nil {
		t.Error("invalid block label size accepted")
	}
	blockSize = 16
	chart := layers[3].Visual
	fixed := 800.0
	chart.AxisMax = &fixed
	chart.ShowLabels, chart.AxisTicks = &avoid, &avoid
	chart.LabelSize = &size
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	fixed = 0
	if err := doc.Validate(); err == nil {
		t.Error("invalid axis maximum accepted")
	}
	fixed = 1
	excessive := 2.0
	chart.Rows[0].Value = &excessive
	if err := doc.Validate(); err == nil {
		t.Error("chart value above fixed axis maximum accepted")
	}
	chart.AxisMax = nil
	row := &layers[3].Visual.Rows[0]
	for _, n := range []float64{-1, 1e10} {
		row.Value = &n
		if err := doc.Validate(); err == nil {
			t.Errorf("invalid value accepted %g", n)
		}
	}
	row.Value = nil
	if err := doc.Validate(); err == nil {
		t.Error("omitted value accepted as zero")
	}
}
