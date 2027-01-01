package project

import (
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func TestEmptyContainersRoundTrip(t *testing.T) {
	doc := designFixture(t)
	page := &doc.Pages[0]
	page.Layers = nil
	page.Containers = []Container{
		{ID: "column", Name: "Colonne", Parent: "row", Layout: "column"},
		{ID: "row", Name: "Rangée", Parent: "group", Layout: "row"},
		{ID: "group", Name: "Présentation"},
	}
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	b, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err := json.Unmarshal(b, &restored); err != nil {
		t.Fatal(err)
	}
	if err := restored.Validate(); err != nil || !reflect.DeepEqual(restored, doc) {
		t.Fatalf("empty containers changed or created a drawing layer on reload: %s (%v)", b, err)
	}
	doc.Schema, page.Style = 1, 5
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("legacy schema accepted explicit containers")
	}
	page.Containers = nil
	if err := doc.Validate(); err != nil {
		t.Fatalf("legacy project no longer readable: %v", err)
	}
}

func TestContainerBounds(t *testing.T) {
	var p Page
	for i := 0; i < 64; i++ {
		name := strings.Repeat("🟢", 30)
		p.Containers = append(p.Containers, Container{ID: fmt.Sprintf("folder_%d", i), Name: name})
		p.Layers = append(p.Layers, Layer{ID: fmt.Sprintf("layer_%d", i), Kind: "box"})
	}
	if !p.validLayers() {
		t.Fatal("64 containers should not use any of the 64 layer slots")
	}
	p.Containers = append(p.Containers, Container{ID: "overflow", Name: "One more"})
	if p.validLayers() {
		t.Fatal("accepted 65 explicit containers")
	}
	p.Containers = p.Containers[:9]
	for i := 1; i < len(p.Containers); i++ {
		p.Containers[i].Parent = p.Containers[i-1].ID
	}
	if p.validLayers() {
		t.Fatal("accepted nine levels of empty groups")
	}
	p.Containers = p.Containers[:8]
	if !p.validLayers() {
		t.Fatal("rejected an eight-level branch")
	}
}

func TestContainerValidation(t *testing.T) {
	for name, containers := range map[string][]Container{
		"duplicate":      {{ID: "a", Name: "A"}, {ID: "a", Name: "A"}},
		"invalid ID":     {{ID: "bad id", Name: "A"}},
		"blank name":     {{ID: "a", Name: " \t"}},
		"long name":      {{ID: "a", Name: strings.Repeat("🟢", 30) + "!"}},
		"unknown layout": {{ID: "a", Name: "A", Layout: "grid"}},
		"missing parent": {{ID: "a", Name: "A", Parent: "unknown"}},
		"self parent":    {{ID: "a", Name: "A", Parent: "a"}},
		"cycle":          {{ID: "a", Name: "A", Parent: "b"}, {ID: "b", Name: "B", Parent: "a"}},
	} {
		t.Run(name, func(t *testing.T) {
			doc := designFixture(t)
			doc.Pages[0].Containers = containers
			if !errors.Is(doc.Validate(), ErrInvalid) {
				t.Fatal("invalid container registry was accepted")
			}
		})
	}
}

func TestContainerAndLayerPathsMustAgree(t *testing.T) {
	doc := designFixture(t)
	page := &doc.Pages[0]
	page.Containers = []Container{
		{ID: "root", Name: "Root"},
		{ID: "card", Name: "Card", Parent: "root", Layout: "column"},
	}
	layer := &page.Layers[1]
	layer.Ancestors = []LayerFolder{{ID: "root", Name: "Root"}, {ID: "card", Name: "Card"}}
	layer.FolderID, layer.FolderName = "implicit", "Regular template group"
	if err := doc.Validate(); err != nil {
		t.Fatalf("implicit child of manual container was rejected: %v", err)
	}
	layer.Ancestors[1].Name = "Conflicting name"
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("layer renamed a registered ancestor")
	}
	layer.Ancestors = nil
	layer.FolderID, layer.FolderName = "card", "Card"
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("nested container was referenced at the root")
	}
	layer.Ancestors = []LayerFolder{{ID: "root", Name: "Root"}}
	if err := doc.Validate(); err != nil {
		t.Fatalf("matching child folder was rejected: %v", err)
	}
	page.Containers = page.Containers[1:]
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("an implicit layer folder was accepted as a registered parent")
	}
}

func TestFlowSpacingAndAlignment(t *testing.T) {
	doc := designFixture(t)
	gap := 40
	doc.Pages[0].Containers = []Container{{ID: "row", Name: "Row", Layout: "row", Gap: &gap, Align: "end"}}
	data, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var copy Project
	if err = json.Unmarshal(data, &copy); err != nil {
		t.Fatal(err)
	}
	if err = copy.Validate(); err != nil || !reflect.DeepEqual(doc, copy) {
		t.Fatalf("flow options failed round trip: %v", err)
	}
	for _, bad := range []int{-1, 241} {
		gap = bad
		if !errors.Is(doc.Validate(), ErrInvalid) {
			t.Fatal("invalid flow gap accepted")
		}
	}
	gap = 0
	if err = doc.Validate(); err != nil {
		t.Fatal("zero gap must be retained")
	}
	doc.Pages[0].Containers[0].Align = "left"
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("invalid flow alignment accepted")
	}
	doc.Pages[0].Containers[0].Align = "center"
	doc.Pages[0].Containers[0].Layout = ""
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("free container accepted flow-only settings")
	}
}
