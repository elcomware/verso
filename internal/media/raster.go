package media

import (
	"bytes"
	"context"
	"encoding/base64"
	"image"
	"image/color"
	"image/jpeg"
	_ "image/png"
	"net/http"

	"github.com/elcomware/social-studio/internal/media/core"
)

type images struct {
	client   *http.Client
	previews chan struct{}
	imports  chan struct{}
}

func newImages(client *http.Client) *images {
	return &images{client, make(chan struct{}, 5), make(chan struct{}, 1)}
}

func (i *images) Preview(ctx context.Context, c core.Candidate) (string, error) {
	select {
	case i.previews <- struct{}{}:
		defer func() { <-i.previews }()
	case <-ctx.Done():
		return "", ctx.Err()
	}
	data, w, h, err := i.read(ctx, c.Preview, 2<<20, 3_000_000, 300, 74)
	if err != nil || w < 16 || h < 16 {
		return "", unavailable
	}
	return data, nil
}
func (i *images) Import(ctx context.Context, c core.Candidate) (string, int, int, error) {
	select {
	case i.imports <- struct{}{}:
		defer func() { <-i.imports }()
	case <-ctx.Done():
		return "", 0, 0, ctx.Err()
	}
	return i.read(ctx, c.Original, 12<<20, 16_000_000, 1920, 89)
}

// No browser-supplied URLs, bearer tokens, cookies or headers are forwarded.
// Restrict the fetch even if a provider returns an unexpected image host.
func (i *images) read(ctx context.Context, endpoint string, maxBytes int64, maxPixels, longest, quality int) (string, int, int, error) {
	if !trusted(endpoint, "api.openverse.org", "cdn.stocksnap.io", "pd.w.org", "live.staticflickr.com", "upload.wikimedia.org", "thumb.wikimedia.org", "images.pexels.com", "www.artic.edu") && !pixabayImage(endpoint) {
		return "", 0, 0, unavailable
	}
	data, err := get(ctx, i.client, endpoint, "image/jpeg, image/png", "", maxBytes)
	if err != nil {
		return "", 0, 0, err
	}
	cfg, kind, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || (kind != "jpeg" && kind != "png") || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 16384 || cfg.Height > 16384 || cfg.Width*cfg.Height > maxPixels {
		return "", 0, 0, unavailable
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil || ctx.Err() != nil {
		return "", 0, 0, unavailable
	}
	result := shrink(src, longest)
	var buf bytes.Buffer
	if jpeg.Encode(&buf, result, &jpeg.Options{Quality: quality}) != nil {
		return "", 0, 0, unavailable
	}
	b := result.Bounds()
	return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(buf.Bytes()), b.Dx(), b.Dy(), nil
}

// Downsample with a box filter rather than discarding alternating rows.
// Drawing transparent pixels over white prevents a black matte on PNGs.
// Fresh JPEG encoding strips any original EXIF and location metadata.
func shrink(src image.Image, maxSide int) image.Image {
	bounds := src.Bounds()
	w, h := bounds.Dx(), bounds.Dy()
	edge := max(w, h)
	if edge <= maxSide && src.ColorModel() == color.YCbCrModel {
		return src
	}
	sw, sh := w, h
	if edge > maxSide {
		sw = max(1, (w*maxSide+edge/2)/edge)
		sh = max(1, (h*maxSide+edge/2)/edge)
	}
	dst := image.NewRGBA(image.Rect(0, 0, sw, sh))
	for y := range sh {
		sy, ey := bounds.Min.Y+y*h/sh, bounds.Min.Y+(y+1)*h/sh
		for x := range sw {
			sx, ex := bounds.Min.X+x*w/sw, bounds.Min.X+(x+1)*w/sw
			var red, green, blue uint64
			for yy := sy; yy < ey; yy++ {
				for xx := sx; xx < ex; xx++ {
					r, g, b, a := src.At(xx, yy).RGBA()
					red += uint64(r + 65535 - a)
					green += uint64(g + 65535 - a)
					blue += uint64(b + 65535 - a)
				}
			}
			scale := uint64((ex-sx)*(ey-sy)) * 257
			dst.SetRGBA(x, y, color.RGBA{R: uint8(red / scale), G: uint8(green / scale), B: uint8(blue / scale), A: 255})
		}
	}
	return dst
}
