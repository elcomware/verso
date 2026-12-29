package project

import (
	"encoding/json"
	"reflect"
	"testing"
)

func TestNativeDecorationRoundTrip(t *testing.T) {
	doc := designFixture(t)
	layers := []Layer{}
	for _, name := range []string{
		"grid", "footer", "capsule", "panel", "halftone", "halftoneFine", "halftoneBand", "halftoneShort",
		"lowerDiagonal", "diagonalField", "taperedEdge", "wave", "swell", "halfDisc",
		"pinstripe", "pennant", "arc", "spark", "ticket", "rosette", "rail", "port", "echo", "current",
	} {
		layer := Layer{ID: name, Kind: "box", Decoration: &name, Emphasis: Emphasis{Ink: "#073f85"}}
		if name == "capsule" || name == "panel" || name == "current" {
			layer.ElementPaper = "#42903a"
		}
		layers = append(layers, layer)
	}
	doc.Pages[0].Layers = layers
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	data, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var copy Project
	if err := json.Unmarshal(data, &copy); err != nil || !reflect.DeepEqual(doc, copy) {
		t.Fatalf("decoration changed in storage (%v)", err)
	}
}

func TestInvalidNativeDecoration(t *testing.T) {
	for _, data := range []string{
		`{"kind":"box","decoration":"unknown"}`, `{"kind":"box","decoration":""}`,
		`{"kind":"text","decoration":"panel"}`, `{"kind":"ellipse","decoration":"panel"}`,
		`{"kind":"box","decoration":"footer","elementPaper":"#000000"}`,
		`{"kind":"box","decoration":"capsule","elementPaper":"invalid"}`,
		`{"kind":"box","decoration":"grid","zoom":2}`, `{"kind":"box","decoration":"halftone","photoShade":true}`,
	} {
		var layer Layer
		if err := json.Unmarshal([]byte(data), &layer); err != nil {
			t.Fatal(err)
		}
		layer.ID = "invalid"
		if (Page{Layers: []Layer{layer}}).validLayers() {
			t.Errorf("accepted %s", data)
		}
	}
}
