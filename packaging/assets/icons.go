//go:build ignore

// Run from native.sh after Wails has resized the folded Verso mark.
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
	pine  = color.RGBA{7, 61, 52, 255}
	paper = color.RGBA{255, 243, 220, 255}
	mint  = color.RGBA{159, 221, 191, 255}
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
	draw.Draw(out, out.Bounds(), image.NewUniform(pine), image.Point{}, draw.Src)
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
	if mark.RGBAAt(512, 96) != pine || mark.RGBAAt(430, 512) != paper || mark.RGBAAt(580, 512) != mint {
		log.Fatal("expected Verso’s folded V in build/appicon.png")
	}
	saveIcon("build/ios/icon.png", mark)
	// Use an 80 dp copy of the artwork inside Android's 108 dp layer. This
	// keeps the V within the 66 dp safe circle across launcher masks.
	for density, size := range map[string]int{"mdpi": 80, "hdpi": 120, "xhdpi": 160, "xxhdpi": 240, "xxxhdpi": 320} {
		src := readIcon(fmt.Sprintf("build/icons/%dx%d.png", size, size), size)
		side := size * 108 / 80
		pad := (side - size) / 2
		dst := image.NewNRGBA(image.Rect(0, 0, side, side))
		// Retain both page colours. The opaque tile and launcher background use the same pine.
		draw.Draw(dst, image.Rect(pad, pad, pad+size, pad+size), src, image.Point{}, draw.Src)
		saveIcon("build/android/app/src/main/res/drawable-"+density+"/studio_foreground.png", dst)
	}
}
