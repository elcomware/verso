//go:build ignore

// Run from native.sh after Wails has resized the two-colour Studio mark.
// Only generated files under build/ are ever written.
package main

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"log"
	"os"
	"path/filepath"
)

var (
	graphite = color.RGBA{32, 34, 38, 255}
	paper    = color.NRGBA{251, 250, 246, 255}
)

func check(err error) {
	if err != nil {
		log.Fatal(err)
	}
}

func readIcon(path string, size int) *image.RGBA {
	data, err := os.ReadFile(path)
	check(err)
	src, err := png.Decode(bytes.NewReader(data))
	check(err)
	if src.Bounds() != image.Rect(0, 0, size, size) {
		log.Fatalf("unexpected size for %s", path)
	}
	// Fill rounded corners. iOS supplies the mask and needs a full-bleed image.
	out := image.NewRGBA(src.Bounds())
	draw.Draw(out, out.Bounds(), image.NewUniform(graphite), image.Point{}, draw.Src)
	draw.Draw(out, out.Bounds(), src, image.Point{}, draw.Over)
	return out
}
func saveIcon(path string, img image.Image) {
	check(os.MkdirAll(filepath.Dir(path), 0755))
	var buf bytes.Buffer
	check(png.Encode(&buf, img))
	check(os.WriteFile(path, buf.Bytes(), 0644))
}

func main() {
	mark := readIcon("build/appicon.png", 1024)
	// Fail on accidental fallback to the Wails example or a mismatched palette.
	if mark.RGBAAt(512, 96) != graphite || mark.RGBAAt(512, 512) != color.RGBAModel.Convert(paper) {
		log.Fatal("expected Social Studio's two-colour mark in build/appicon.png")
	}
	saveIcon("build/ios/icon.png", mark)
	// Use an 80 dp copy of the artwork inside Android's 108 dp layer. This
	// keeps the S within the 66 dp safe circle across launcher masks.
	for density, size := range map[string]int{"mdpi": 80, "hdpi": 120, "xhdpi": 160, "xxhdpi": 240, "xxxhdpi": 320} {
		src := readIcon(fmt.Sprintf("build/icons/%dx%d.png", size, size), size)
		side := size * 108 / 80
		pad := (side - size) / 2
		dst := image.NewNRGBA(image.Rect(0, 0, side, side))
		// Recover anti-aliased glyph coverage from the mark's red channel.
		for y := range size {
			for x := range size {
				ink := paper
				coverage := int(src.RGBAAt(x, y).R) - int(graphite.R)
				ink.A = uint8(max(0, min(255, coverage*255/int(paper.R-graphite.R))))
				dst.SetNRGBA(x+pad, y+pad, ink)
			}
		}
		saveIcon("build/android/app/src/main/res/drawable-"+density+"/studio_foreground.png", dst)
	}
}
