// Command cardpreviews emits half-resolution gallery thumbnails on stdout.
// It runs from the frontend directory during a production build. Inputs are
// the explicit public sample list only, never uploads or client libraries.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"os"
	"path/filepath"
)

type preview struct {
	Width  int    `json:"width"`
	Height int    `json:"height"`
	Data   []byte `json:"data"`
}

// Average each 2×2 square instead of dropping alternate rows and columns.
func half(src image.Image) *image.RGBA {
	box := src.Bounds()
	dst := image.NewRGBA(image.Rect(0, 0, box.Dx()/2, box.Dy()/2))
	for y := 0; y < dst.Rect.Dy(); y++ {
		for x := 0; x < dst.Rect.Dx(); x++ {
			var r, g, b uint32
			for dy := 0; dy < 2; dy++ {
				for dx := 0; dx < 2; dx++ {
					rr, gg, bb, _ := src.At(box.Min.X+2*x+dx, box.Min.Y+2*y+dy).RGBA()
					r += rr
					g += gg
					b += bb
				}
			}
			dst.SetRGBA(x, y, color.RGBA{uint8((r + 514) / 1028), uint8((g + 514) / 1028), uint8((b + 514) / 1028), 255})
		}
	}
	return dst
}

func makePreview(file string) (preview, error) {
	f, err := os.Open(file)
	if err != nil {
		return preview{}, err
	}
	defer f.Close()
	src, err := jpeg.Decode(f)
	if err != nil {
		return preview{}, err
	}
	thumb := half(src)
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, thumb, &jpeg.Options{Quality: 85}); err != nil {
		return preview{}, err
	}
	return preview{thumb.Rect.Dx(), thumb.Rect.Dy(), buf.Bytes()}, nil
}

func main() {
	result := map[string]preview{}
	for dir, names := range map[string][]string{
		"../assets/builtin/images/studio":      {"hero", "arch", "veil", "audio", "petal", "jazz", "run"},
		"../assets/builtin/images/photographs": {"clay", "haven", "catch", "essence", "speaker", "chair", "valley", "facade"},
	} {
		for _, name := range names {
			file := filepath.Join(dir, name+".jpg")
			p, err := makePreview(file)
			if err != nil {
				fmt.Fprintln(os.Stderr, file, err)
				os.Exit(1)
			}
			result[name] = p
		}
	}
	if err := json.NewEncoder(os.Stdout).Encode(result); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
