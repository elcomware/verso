package project

import (
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func designFixture(t *testing.T) Project {
	t.Helper()
	// A browser selection around "Lomé" starts at 3: the emoji occupies two
	// UTF-16 code units. The two texts deliberately have different lengths.
	const raw = `{
	  "schema":2, "id":"december", "name":"December", "locale":"fr", "format":"portrait",
	  "pages":[{"id":"intro","style":11,"accent":"gold","zoom":100,"shade":65,
	    "x":8,"y":31,"size":98,"align":"left","logo":"full","duration":5,
	    "en":{"title":"Hello"},"fr":{"title":"👋 Lomé"},
	    "layers":[
	      {"id":"wash","kind":"box","x":0,"y":0.8,"w":1,"h":0.2,"opacity":0.4,"locked":true},
	      {"id":"title","kind":"text","field":"title","bold":true,"face":"Montserrat",
	        "runs":{"fr":[{"from":3,"to":7,"ink":"#D4A853","bold":false}],"en":[{"from":0,"to":5,"italic":true}]}},
	      {"id":"extra","kind":"text","angle":-12,"en":"Info","fr":"Détails",
	        "runs":{"fr":[{"from":0,"to":7,"underline":true}]}},
	      {"id":"identity","kind":"brand","hidden":true}
	    ]
	  }]
	}`
	var doc Project
	if err := json.Unmarshal([]byte(raw), &doc); err != nil {
		t.Fatal(err)
	}
	return doc
}

func TestLayerRoundTrip(t *testing.T) {
	doc := designFixture(t)
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	layers := doc.Pages[0].Layers
	if layers[0].X == nil || *layers[0].X != 0 || !layers[0].Locked || !layers[3].Hidden {
		t.Fatal("a pinned origin, lock or visibility flag was lost")
	}
	word := layers[1].Runs["fr"][0]
	if word.Bold == nil || *word.Bold || word.Italic != nil || word.Ink != "#D4A853" {
		t.Fatal("distinguish explicit false from inherited formatting")
	}
	b, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err := json.Unmarshal(b, &restored); err != nil {
		t.Fatal(err)
	}
	if err := restored.Validate(); err != nil || !reflect.DeepEqual(doc, restored) {
		t.Fatalf("changed layers after restoring the portable format: %s (%v)", b, err)
	}
}

func TestLayerSchemaCompatibility(t *testing.T) {
	doc := designFixture(t)
	page := &doc.Pages[0]
	doc.Schema = 1
	page.Style = 5
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("legacy schema cannot store live layers")
	}
	page.Layers = nil
	if err := doc.Validate(); err != nil {
		t.Fatalf("legacy project no longer readable: %v", err)
	}
	page.Style = 6
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("legacy schema cannot store new artwork")
	}
	doc.Schema = 2
	for style := 0; style <= 24; style++ {
		page.Style = style
		if err := doc.Validate(); err != nil {
			t.Fatalf("schema 2 rejected artwork %d: %v", style, err)
		}
	}
	page.Style = 25
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("unknown artwork was accepted")
	}
}

func TestPageLocalLayerIDsAndCapacity(t *testing.T) {
	doc := designFixture(t)
	page := &doc.Pages[0]
	for i := len(page.Layers); i < 64; i++ {
		page.Layers = append(page.Layers, Layer{Kind: "ellipse", ID: fmt.Sprintf("shape-%d", i)})
	}
	second := *page
	second.ID = "next"
	doc.Pages = append(doc.Pages, second)
	if err := doc.Validate(); err != nil {
		t.Fatalf("layer IDs may repeat across copied pages: %v", err)
	}
	doc.Pages[1].Layers = append(doc.Pages[1].Layers, Layer{ID: "one-more", Kind: "line"})
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("accepted more than 64 layers on one page")
	}
}

func TestLayerValidation(t *testing.T) {
	n := func(v float64) *float64 { return &v }
	for name, mutate := range map[string]func([]Layer){
		"unknown object":         func(ls []Layer) { ls[0].Kind = "unknown" },
		"duplicate id":           func(ls []Layer) { ls[0].ID = ls[1].ID },
		"duplicate field":        func(ls []Layer) { ls[2].Field = "title" },
		"invalid text field":     func(ls []Layer) { ls[1].Field = "caption" },
		"negative position":      func(ls []Layer) { ls[1].X = n(-0.01) },
		"invalid height":         func(ls []Layer) { ls[0].H = n(0) },
		"invalid width":          func(ls []Layer) { ls[0].W = n(1.01) },
		"invalid angle":          func(ls []Layer) { ls[2].Angle = 181 },
		"invalid opacity":        func(ls []Layer) { ls[0].Opacity = n(1.1) },
		"invalid line spacing":   func(ls []Layer) { ls[1].Leading = n(3) },
		"invalid tracking":       func(ls []Layer) { ls[1].Tracking = n(-25) },
		"invalid font size":      func(ls []Layer) { ls[1].Size = n(401) },
		"invalid face":           func(ls []Layer) { ls[1].Face = "Unknown" },
		"invalid alignment":      func(ls []Layer) { ls[1].Align = "end" },
		"invalid colour":         func(ls []Layer) { ls[1].Runs["fr"][0].Ink = "red" },
		"negative offset":        func(ls []Layer) { ls[1].Runs["fr"][0].From = -1 },
		"empty span":             func(ls []Layer) { ls[1].Runs["fr"][0].To = 3 },
		"overflow in field text": func(ls []Layer) { ls[1].Runs["en"][0].To = 6 },
		"overflow in free text":  func(ls []Layer) { ls[2].Runs["fr"][0].To = 8 },
		"unknown language":       func(ls []Layer) { ls[1].Runs["it"] = []Span{{From: 0, To: 1}} },
		"overlapping spans":      func(ls []Layer) { ls[1].Runs["fr"] = []Span{{From: 0, To: 4}, {From: 3, To: 5}} },
		"formatting on shape":    func(ls []Layer) { ls[0].Runs = ls[1].Runs },
		"missing image":          func(ls []Layer) { ls[0].Kind = "image" },
		"remote picture":         func(ls []Layer) { ls[0].Kind = "image"; ls[0].Photo = "https://example.org/x.jpg" },
		"excessive spans": func(ls []Layer) {
			ls[2].EN = strings.Repeat("a", 257)
			for i := 0; i < 257; i++ {
				ls[2].Runs["en"] = append(ls[2].Runs["en"], Span{From: i, To: i + 1})
			}
		},
	} {
		t.Run(name, func(t *testing.T) {
			doc := designFixture(t)
			mutate(doc.Pages[0].Layers)
			if !errors.Is(doc.Validate(), ErrInvalid) {
				t.Fatalf("invalid %s was accepted", name)
			}
		})
	}
}

func TestLayerWireTypes(t *testing.T) {
	for _, input := range []string{
		`{"size":"large"}`, `{"bold":"false"}`, `{"locked":1}`,
		`{"runs":{"fr":[{"from":0.5,"to":2}]}}`, `{"angle":[]}`,
	} {
		var l Layer
		if err := json.Unmarshal([]byte(input), &l); err == nil {
			t.Errorf("accepted %s", input)
		}
	}
}

func TestFolderAndTextBackground(t *testing.T) {
	doc := designFixture(t)
	layers := doc.Pages[0].Layers
	for i := range layers[:2] {
		layers[i].FolderID, layers[i].FolderName = "masthead", "En-tête"
	}
	layers[1].TextBackground = "#0c2A32"
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	b, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err := json.Unmarshal(b, &restored); err != nil || !reflect.DeepEqual(doc, restored) {
		t.Fatalf("folder or colour lost during round trip: %v", err)
	}
	for _, invalid := range []Layer{
		{ID: "other", Kind: "text", FolderID: "masthead", FolderName: "Different"},
		{ID: "other", Kind: "box", FolderID: "bad id", FolderName: "Title"},
		{ID: "other", Kind: "text", FolderName: "Orphan"},
		{ID: "other", Kind: "text", FolderID: "no-name"},
		{ID: "other", Kind: "text", FolderID: "blank", FolderName: "   "},
		{ID: "other", Kind: "text", FolderID: "long", FolderName: strings.Repeat("😀", 31)},
		{ID: "other", Kind: "text", TextBackground: "red"},
		{ID: "other", Kind: "box", TextBackground: "#abcdef"},
	} {
		doc.Pages[0].Layers = append(layers, invalid)
		if doc.Validate() == nil {
			t.Fatalf("accepted invalid layer %+v", invalid)
		}
	}
}

func TestPhotoShading(t *testing.T) {
	doc := designFixture(t)
	layer := Layer{ID: "shade", Kind: "box", PhotoShade: true}
	doc.Pages[0].Layers = append(doc.Pages[0].Layers, layer)
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	b, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err = json.Unmarshal(b, &restored); err != nil || !reflect.DeepEqual(doc, restored) {
		t.Fatal("shading did not survive", err)
	}
	layers := restored.Pages[0].Layers
	layers[len(layers)-1].Kind = "text"
	if restored.Validate() == nil {
		t.Fatal("accepted photo shading on text")
	}
}

func TestCharacterStylesAndDetachedFields(t *testing.T) {
	doc := designFixture(t)
	layer := &doc.Pages[0].Layers[1]
	scale, yes := 135, true
	layer.Runs["fr"][0].Emphasis = Emphasis{
		Ink: "#214253", Strike: &yes, Highlight: "#FFEF66", Scale: &scale, Script: "sub",
	}
	data, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err := json.Unmarshal(data, &restored); err != nil || restored.Validate() != nil || !reflect.DeepEqual(restored, doc) {
		t.Fatalf("rich text did not round-trip: %v", err)
	}
	small, large := 49, 301
	for _, invalid := range []Emphasis{
		{Highlight: "red"}, {Scale: &small}, {Scale: &large}, {Script: "unrecognised"},
	} {
		layer.Runs["fr"][0].Emphasis = invalid
		title := doc.Pages[0].FR.Title
		variant := CopyOverrides{"wide": {"fr": {"title": {Value: &title, Runs: layer.Runs["fr"]}}}}
		if doc.Validate() == nil || variant.valid() {
			t.Fatalf("invalid style allowed in project or format-specific wording: %+v", invalid)
		}
	}
	layer.Runs["fr"] = []Span{{From: 1, To: 3}}
	if doc.Validate() == nil {
		t.Fatal("selection split a UTF-16 surrogate pair")
	}
}

func TestNestedFolderPaths(t *testing.T) {
	doc := designFixture(t)
	layers := doc.Pages[0].Layers
	for i := range layers[:2] {
		layers[i].FolderID, layers[i].FolderName = "stamp", "Logo"
		layers[i].Ancestors = []LayerFolder{{ID: "header", Name: "En-tête"}}
	}
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	b, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err := json.Unmarshal(b, &restored); err != nil || !reflect.DeepEqual(doc, restored) {
		t.Fatalf("lost nested membership: %v", err)
	}
	for _, chain := range [][]LayerFolder{
		nil, {}, {{ID: "stamp", Name: "Logo"}}, {{ID: "other", Name: "En-tête"}},
		{{ID: "header", Name: "Different"}}, {{ID: "header", Name: "En-tête"}, {ID: "header", Name: "En-tête"}},
	} {
		layers[1].Ancestors = chain
		if doc.Validate() == nil {
			t.Fatalf("invalid folder path accepted: %+v", chain)
		}
	}
}

func TestLayerHierarchyDepthLimit(t *testing.T) {
	doc := designFixture(t)
	l := &doc.Pages[0].Layers[0]
	l.FolderID, l.FolderName = "leaf", "Image et texte"
	for i := 1; i <= 7; i++ {
		l.Ancestors = append(l.Ancestors, LayerFolder{ID: fmt.Sprintf("group-%d", i), Name: "Étage"})
	}
	if err := doc.Validate(); err != nil {
		t.Fatalf("expected eight levels to be valid: %v", err)
	}
	l.Ancestors = append(l.Ancestors, LayerFolder{ID: "ninth", Name: "Trop profond"})
	if doc.Validate() == nil {
		t.Fatal("accepted group at depth nine")
	}
}

func TestHiddenFolderReferences(t *testing.T) {
	doc := designFixture(t)
	l := &doc.Pages[0].Layers[0]
	l.FolderID, l.FolderName = "photo", "Portrait"
	l.Ancestors = []LayerFolder{{ID: "content", Name: "Contenu"}}
	l.Hidden = true
	for _, key := range []string{"photo", "content"} {
		l.HiddenBy = key
		if err := doc.Validate(); err != nil {
			t.Fatal(err)
		}
	}
	l.HiddenBy = "other"
	if doc.Validate() == nil {
		t.Fatal("accepted visibility owner outside the layer's path")
	}
	l.HiddenBy, l.Hidden = "photo", false
	if doc.Validate() == nil {
		t.Fatal("accepted a visibility owner for a visible layer")
	}
}

func TestBundledElements(t *testing.T) {
	doc := designFixture(t)
	valid := Layer{ID: "diagram", Kind: "element", ElementID: 1, Emphasis: Emphasis{Ink: "#137967"}}
	for id := 1; id <= 244; id++ {
		test := valid
		test.ElementID = id
		if !(Page{Layers: []Layer{test}}).validLayers() {
			t.Errorf("bundled ID %d rejected", id)
		}
	}
	last := valid
	last.ID, last.ElementID, last.ElementPaper = "footer", 244, "#FBFAF7"
	doc.Pages[0].Layers = append(doc.Pages[0].Layers, valid, last)
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	b, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if json.Unmarshal(b, &restored) != nil || restored.Validate() != nil || !reflect.DeepEqual(doc, restored) {
		t.Fatal("element ID, ink or paper was lost on save")
	}
	for name, mutate := range map[string]func(*Layer){
		"missing ID":     func(l *Layer) { l.ElementID = 0 },
		"unknown ID":     func(l *Layer) { l.ElementID = 245 },
		"negative ID":    func(l *Layer) { l.ElementID = -1 },
		"missing ink":    func(l *Layer) { l.Ink = "" },
		"not a colour":   func(l *Layer) { l.ElementPaper = "<svg/>" },
		"not an element": func(l *Layer) { l.Kind = "box" },
		"image payload":  func(l *Layer) { l.Photo = "data:image/jpeg;base64,123" },
	} {
		l := valid
		mutate(&l)
		if (Page{Layers: []Layer{l}}).validLayers() {
			t.Errorf("accepted %s", name)
		}
	}
}

func TestIllustrationPalette(t *testing.T) {
	doc := designFixture(t)
	moon := Layer{ID: "moon", Kind: "element", ElementID: 232, Emphasis: Emphasis{Ink: "#142F3A"},
		ElementPalette: Palette{"#FFBE49": "#7733ee"}}
	doc.Pages[0].Layers = []Layer{moon}
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	data, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if json.Unmarshal(data, &restored) != nil || restored.Validate() != nil || !reflect.DeepEqual(doc, restored) {
		t.Fatal("lost a changed illustration colour on save")
	}
	for _, invalid := range []Palette{{"#ffbe49": "#888888"}, {"#142F3A": "#112233"}, {"#FFBE49": "red"}} {
		l := moon
		l.ElementPalette = invalid
		if (Page{Layers: []Layer{l}}).validLayers() {
			t.Errorf("accepted invalid palette %v", invalid)
		}
	}
	moon.ElementID = 231
	if (Page{Layers: []Layer{moon}}).validLayers() {
		t.Fatal("accepted a palette on a monochrome vector")
	}
}
