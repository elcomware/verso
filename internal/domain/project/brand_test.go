package project

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"reflect"
	"strings"
	"testing"
)

func brandFixture(t *testing.T) Project {
	t.Helper()
	doc := designFixture(t)
	img := image.NewRGBA(image.Rect(0, 0, 2, 2))
	var logo, bg bytes.Buffer
	if err := png.Encode(&logo, img); err != nil {
		t.Fatal(err)
	}
	if err := jpeg.Encode(&bg, img, nil); err != nil {
		t.Fatal(err)
	}
	doc.Pages[0].Brand = &Brand{
		Name: "Lomé", Logo: "data:image/png;base64," + base64.StdEncoding.EncodeToString(logo.Bytes()),
		Accent: "#Ae1277", Ink: "#101010", Paper: "#ffffff", Font: "Inter",
	}
	doc.Pages[0].Background = &Background{
		Name: "Dunes", Src: "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(bg.Bytes()),
	}
	return doc
}

func TestBrandSnapshotRoundTrip(t *testing.T) {
	doc := brandFixture(t)
	second := doc.Pages[0]
	second.ID = "second"
	second.Background = nil
	kit := *second.Brand
	kit.Font, kit.Logo = "Montserrat", ""
	second.Brand = &kit
	doc.Pages = append(doc.Pages, second)
	data, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(data, []byte(`"logo":""`)) || bytes.Count(data, []byte(`"background":`)) != 1 {
		t.Fatal("preserve an empty logo and omit absent backgrounds")
	}
	var restored Project
	if err := json.Unmarshal(data, &restored); err != nil {
		t.Fatal(err)
	}
	if err := restored.Validate(); err != nil || !reflect.DeepEqual(doc, restored) {
		t.Fatalf("brand snapshot changed on round trip: %v", err)
	}
}

func TestOptionalPageAssets(t *testing.T) {
	doc := brandFixture(t)
	p := &doc.Pages[0]
	p.Layers, p.Style = nil, 1
	brand, bg := p.Brand, p.Background
	for _, b := range []*Brand{nil, brand} {
		for _, back := range []*Background{nil, bg} {
			p.Brand, p.Background = b, back
			doc.Schema = 2
			if err := doc.Validate(); err != nil {
				t.Fatal(err)
			}
			doc.Schema = 1
			if ok := doc.Validate() == nil; ok != (b == nil && back == nil) {
				t.Fatalf("legacy schema accepted assets or rejected an unbranded page")
			}
		}
	}
}

func TestInvalidBrandAssets(t *testing.T) {
	for name, mutate := range map[string]func(*Page){
		"long name":             func(p *Page) { p.Brand.Name = strings.Repeat("👋", 41) },
		"blank name":            func(p *Page) { p.Brand.Name = "  " },
		"invalid ink":           func(p *Page) { p.Brand.Ink = "#123" },
		"invalid paper":         func(p *Page) { p.Brand.Paper = "white" },
		"invalid accent":        func(p *Page) { p.Brand.Accent = "#12345z" },
		"unknown font":          func(p *Page) { p.Brand.Font = "Courier" },
		"svg":                   func(p *Page) { p.Brand.Logo = "data:image/svg+xml;base64,PHN2Zy8+" },
		"mislabeled svg":        func(p *Page) { p.Brand.Logo = "data:image/png;base64,PHN2Zy8+" },
		"jpeg logo":             func(p *Page) { p.Brand.Logo = p.Background.Src },
		"mislabeled jpeg":       func(p *Page) { p.Brand.Logo = strings.Replace(p.Background.Src, "jpeg", "png", 1) },
		"external background":   func(p *Page) { p.Background.Src = "https://example.org/bg.jpg" },
		"corrupt background":    func(p *Page) { p.Background.Src += "%" },
		"blank background name": func(p *Page) { p.Background.Name = "" },
	} {
		t.Run(name, func(t *testing.T) {
			doc := brandFixture(t)
			mutate(&doc.Pages[0])
			if !errors.Is(doc.Validate(), ErrInvalid) {
				t.Fatal("accepted invalid page asset")
			}
		})
	}
}

func TestAdditionalBrandSwatches(t *testing.T) {
	doc := brandFixture(t)
	doc.Pages[0].Brand.ExtraSwatches = []string{"#ABCDEF", "#123456"}
	data, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err := json.Unmarshal(data, &restored); err != nil {
		t.Fatal(err)
	}
	if err := restored.Validate(); err != nil || !reflect.DeepEqual(doc, restored) {
		t.Fatalf("additional swatches did not round trip: %v", err)
	}
	for _, colors := range [][]string{{"#abc"}, {"#ABCDEF", "#abcdef"}, {"#101010"}, {"white"}, make([]string, 14)} {
		doc.Pages[0].Brand.ExtraSwatches = colors
		if !errors.Is(doc.Validate(), ErrInvalid) {
			t.Fatalf("invalid swatches accepted: %v", colors)
		}
	}
}

func TestBrandLabelStyleRoundTrip(t *testing.T) {
	doc := brandFixture(t)
	regular := false
	doc.Pages[0].Brand.LabelStyle = &BrandLabelStyle{Face: "Mono", Bold: &regular}
	data, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var copy Project
	if err = json.Unmarshal(data, &copy); err != nil {
		t.Fatal(err)
	}
	if err = copy.Validate(); err != nil || !reflect.DeepEqual(doc, copy) {
		t.Fatalf("label style changed: %v", err)
	}
	doc.Pages[0].Brand.LabelStyle.Bold = nil
	if doc.Validate() == nil {
		t.Fatal("missing bold allowed")
	}
	doc.Pages[0].Brand.LabelStyle = &BrandLabelStyle{Face: "InvalidFace", Bold: &regular}
	if doc.Validate() == nil {
		t.Fatal("invalid face allowed")
	}
	doc.Pages[0].Brand.LabelStyle = nil
	if err = doc.Validate(); err != nil {
		t.Fatal(err)
	}
}
