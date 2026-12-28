package project

import (
	"encoding/json"
	"os"
	"reflect"
	"strings"
	"testing"
)

func TestObjectMotionContract(t *testing.T) {
	data, err := os.ReadFile("testdata/object-motion.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases struct{ Valid, Invalid []json.RawMessage }
	if err = json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	for _, raw := range cases.Valid {
		var l Layer
		if err = json.Unmarshal(raw, &l); err != nil {
			t.Fatal(err)
		}
		l.ID = "object"
		p := Page{Layers: []Layer{l}}
		if !p.validLayers() {
			t.Errorf("Rejected %s", raw)
			continue
		}
		saved, err := json.Marshal(p)
		if err != nil {
			t.Fatal(err)
		}
		var restored Page
		if err = json.Unmarshal(saved, &restored); err != nil {
			t.Fatal(err)
		}
		if !restored.validLayers() {
			t.Fatalf("Invalid restored layer %s", raw)
		}
		var original, output map[string]any
		record, err := json.Marshal(restored.Layers[0])
		if err != nil {
			t.Fatal(err)
		}
		if err = json.Unmarshal(raw, &original); err != nil {
			t.Fatal(err)
		}
		if err = json.Unmarshal(record, &output); err != nil {
			t.Fatal(err)
		}
		delete(output, "id")
		if !reflect.DeepEqual(original, output) {
			t.Errorf("Motion changed: %s to %s", raw, record)
		}
	}
	for _, raw := range cases.Invalid {
		var l Layer
		payload := []byte(`{"kind":"text","id":"object","motion":` + string(raw) + `}`)
		if err = json.Unmarshal(payload, &l); err == nil && (Page{Layers: []Layer{l}}).validLayers() {
			t.Errorf("Accepted invalid motion %s", raw)
		}
	}
}

func TestMotionPathLimits(t *testing.T) {
	if validMotionPath("M0 0" + strings.Repeat("L0 0", 512)) {
		t.Error("Missing command cap")
	}
	if validMotionPath("M0 0" + strings.Repeat(" ", 8192)) {
		t.Error("Missing length cap")
	}
	var m ObjectMotion
	for range 256 {
		m.Paths = append(m.Paths, "M10 20H0")
	}
	if !m.valid("brand") {
		t.Fatal("Rejected allowed path count")
	}
	m.GlyphPaths = []string{"M10 10"}
	if m.valid("text") {
		t.Fatal("Missing combined path count cap")
	}
	m.GlyphPaths = nil
	for i := range m.Paths {
		m.Paths[i] += strings.Repeat(" ", 256)
	}
	if m.valid("line") {
		t.Fatal("Missing path data size cap")
	}
}
