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
