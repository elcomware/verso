package project

import (
	"bytes"
	"encoding/base64"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"strings"
	"unicode/utf16"
)

// Brand and Background are page snapshots. A portable project needs no
// reference to a user's local asset library to render the same design.
type Brand struct {
	Name    string `json:"name"`
	Logo    string `json:"logo"`
	Accent  string `json:"accent"`
	Ink     string `json:"ink"`
	Paper   string `json:"paper"`
	Heading string `json:"heading,omitempty"`
	Font    string `json:"font"`
}

type Background struct {
	Name string `json:"name"`
	Src  string `json:"src"`
}

func (b Brand) valid() bool {
	return validAssetName(b.Name) && (b.Font == "Inter" || b.Font == "Montserrat" || b.Font == "LiberationSerif") &&
		(b.Heading == "" || b.Heading == "Inter" || b.Heading == "Montserrat" || b.Heading == "LiberationSerif") && hexInk.MatchString(b.Accent) && hexInk.MatchString(b.Ink) && hexInk.MatchString(b.Paper) &&
		(b.Logo == "" || validRaster(b.Logo, "png"))
}

func (b Background) valid() bool {
	return validAssetName(b.Name) && validRaster(b.Src, "jpeg")
}

func validAssetName(name string) bool {
	return len(name) <= 240 && strings.TrimSpace(name) != "" && len(utf16.Encode([]rune(name))) <= 80
}

// Check the actual raster type, not just the supplied MIME label. Autosaves
// only need to read the image header, without allocating a full canvas.
func validRaster(src, format string) bool {
	data, ok := strings.CutPrefix(src, "data:image/"+format+";base64,")
	if !ok || len(data) > MaxBytes {
		return false
	}
	buf, err := base64.StdEncoding.Strict().DecodeString(data)
	if err != nil {
		return false
	}
	cfg, kind, err := image.DecodeConfig(bytes.NewReader(buf))
	return err == nil && kind == format && cfg.Width > 0 && cfg.Height > 0 &&
		cfg.Width <= 8192 && cfg.Height <= 8192 && cfg.Width*cfg.Height <= 16_000_000
}
