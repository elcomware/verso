package project

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

// Frontend and storage run the same corpus, including explicit zero values.
func TestLayerPropertyContract(t *testing.T) {
	data, err := os.ReadFile("testdata/layer-properties.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures map[string][]json.RawMessage
	if err = json.Unmarshal(data, &fixtures); err != nil {
		t.Fatal(err)
	}
	for group, items := range fixtures {
		for _, raw := range items {
			var l Layer
			if err = json.Unmarshal(raw, &l); err != nil {
				t.Fatal(err)
			}
			l.ID = "test"
			if (Page{Layers: []Layer{l}}).validLayers() != (group == "valid") {
				t.Errorf("expected %s layer: %s", group, raw)
			}
			if group != "valid" {
				continue
			}
			saved, err := json.Marshal(l)
			if err != nil {
				t.Fatal(err)
			}
			var input, output map[string]any
			if err = json.Unmarshal(raw, &input); err != nil {
				t.Fatal(err)
			}
			if err = json.Unmarshal(saved, &output); err != nil {
				t.Fatal(err)
			}
			delete(output, "id")
			if !reflect.DeepEqual(input, output) {
				t.Errorf("changed properties: %s became %s", raw, saved)
			}
		}
	}
}
