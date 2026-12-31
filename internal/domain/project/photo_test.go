package project

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"reflect"
	"strings"
	"testing"
)

func TestTransparentImageLayer(t *testing.T) {
	doc := designFixture(t)
	raster := func(w int) string {
		pixels := image.NewNRGBA(image.Rect(0, 0, w, 1))
		pixels.SetNRGBA(1, 0, color.NRGBA{R: 255, A: 127})
		var buf bytes.Buffer
		if err := png.Encode(&buf, pixels); err != nil {
			t.Fatal(err)
		}
		return "data:image/png;base64," + base64.StdEncoding.EncodeToString(buf.Bytes())
	}
	src := raster(2)
	doc.Pages[0].Layers = []Layer{{ID: "cutout", Kind: "image", Photo: src}}
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"data:image/png;base64,PHN2Zy8+", "data:image/png;base64,broken",
		strings.Replace(src, "png", "webp", 1), raster(8193)} {
		doc.Pages[0].Layers[0].Photo = bad
		if doc.Validate() == nil {
			t.Fatal("invalid PNG or unsupported layer image accepted")
		}
	}
	doc.Pages[0].Layers[0].Photo = src
	doc.Pages[0].Layers[0].Kind = "box"
	if doc.Validate() == nil {
		t.Fatal("shape accepted a photo")
	}
	doc.Pages[0].Layers[0].Kind = "image"
	doc.Pages[0].Picture = src
	if doc.Validate() == nil {
		t.Fatal("the background photo validator was widened")
	}
}

func TestPhotoTrimAndFeather(t *testing.T) {
	doc := designFixture(t)
	photo := Layer{
		ID: "portrait", Kind: "image", Photo: "data:image/jpeg;base64,AAAA",
		Tone:     &PhotoTone{Exposure: -100, Contrast: 12, Highlights: 100, Shadows: -10, Warmth: 50},
		PhotoFit: "fit", Mask: "round", FlipX: true, FlipY: true,
		Trim:    &PhotoTrim{Top: .12, Right: .25, Bottom: .07, Left: .18},
		Feather: &PhotoFeather{X: 0, Y: .15, ToX: .9, ToY: .7, Strength: .6},
	}
	left, right := photo, photo
	left.ID, left.Mask = "first", "leftHalf"
	right.ID, right.Mask = "second", "rightHalf"
	doc.Pages[0].Layers = []Layer{photo, left, right}
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	portable, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var imported Project
	if err = json.Unmarshal(portable, &imported); err != nil {
		t.Fatal(err)
	}
	if err = imported.Validate(); err != nil || !reflect.DeepEqual(imported, doc) {
		t.Fatalf("photo round trip: %v", err)
	}
	for name, change := range map[string]func(*Layer){
		"unknown mask":     func(l *Layer) { l.Mask = "unsupported" },
		"unknown fit":      func(l *Layer) { l.PhotoFit = "stretch" },
		"shape flip":       func(l *Layer) { *l = Layer{ID: "shape", Kind: "box", FlipX: true} },
		"collapsed width":  func(l *Layer) { l.Trim = &PhotoTrim{Left: .45, Right: .55} },
		"collapsed height": func(l *Layer) { l.Trim = &PhotoTrim{Bottom: .5, Top: .49} },
		"negative trim":    func(l *Layer) { l.Trim = &PhotoTrim{Bottom: -.1} },
		"tone on shape":    func(l *Layer) { *l = Layer{ID: "box", Kind: "box", Tone: &PhotoTone{Exposure: 1}} },
		"excess contrast":  func(l *Layer) { l.Tone = &PhotoTone{Contrast: 101} },
		"invalid shadows":  func(l *Layer) { l.Tone = &PhotoTone{Shadows: -101} },
		"zero length":      func(l *Layer) { l.Feather = &PhotoFeather{Strength: .9} },
		"off image":        func(l *Layer) { l.Feather = &PhotoFeather{ToY: 1.1} },
		"excess strength":  func(l *Layer) { l.Feather = &PhotoFeather{Strength: 1.1, ToX: .4} },
		"non-photo":        func(l *Layer) { l.Photo = ""; l.Kind = "box" },
	} {
		t.Run(name, func(t *testing.T) {
			invalid := photo
			change(&invalid)
			doc.Pages[0].Layers[0] = invalid
			if doc.Validate() == nil {
				t.Fatal("accepted invalid photo edit")
			}
		})
	}
}
