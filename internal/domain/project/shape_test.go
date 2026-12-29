package project

import (
	"encoding/json"
	"reflect"
	"testing"
)

func TestShapeAndLibraryPackRoundTrip(t *testing.T) {
	doc := designFixture(t)
	var layers []Layer
	err := json.Unmarshal([]byte(`[
        {"id":"box","kind":"box","libraryPack":"Violet Grid","libraryItem":"component.violet-21","cornerRadius":50,"strokeWidth":2.5,"strokeInk":"#8cacea","outlineOnly":true},
        {"id":"oval","kind":"ellipse","libraryPack":"Coral Noir","cornerRadius":0,"strokeWidth":0,"outlineOnly":false},
        {"id":"label","kind":"text","libraryPack":"Process Studio","en":"Step 1"},
        {"id":"extra","kind":"box","libraryPack":"The ritual"}
    ]`), &layers)
	if err != nil {
		t.Fatal(err)
	}
	doc.Pages[0].Layers = layers
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	b, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var other Project
	if err := json.Unmarshal(b, &other); err != nil || !reflect.DeepEqual(doc, other) {
		t.Fatalf("shape, explicit zero or library origin lost: %s (%v)", b, err)
	}
}

func TestShapeAndLibraryPackRejected(t *testing.T) {
	for _, raw := range []string{
		`{"kind":"text","strokeWidth":4}`, `{"kind":"line","cornerRadius":0}`,
		`{"kind":"box","cornerRadius":-0.1}`, `{"kind":"ellipse","cornerRadius":51}`,
		`{"kind":"box","strokeWidth":-1}`, `{"kind":"ellipse","strokeWidth":50.1}`,
		`{"kind":"box","outlineOnly":true}`, `{"kind":"box","outlineOnly":true,"strokeWidth":0}`,
		`{"kind":"box","strokeInk":"red"}`, `{"kind":"box","strokeInk":""}`,
		`{"kind":"box","libraryItem":"Unknown"}`, `{"kind":"box","libraryItem":"photo."}`,
		`{"kind":"box","libraryPack":"Unknown"}`, `{"kind":"box","libraryPack":""}`,
	} {
		var layer Layer
		if err := json.Unmarshal([]byte(raw), &layer); err != nil {
			t.Fatal(err)
		}
		layer.ID = "shape"
		if (Page{Layers: []Layer{layer}}).validLayers() {
			t.Errorf("accepted invalid layer %s", raw)
		}
	}
}
