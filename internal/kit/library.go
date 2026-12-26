// Package kit stores the local default brand and imported background packs.
package kit

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image/jpeg"
	"image/png"
	"io"
	"regexp"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

const (
	maxBytes         = 14 << 20
	maxSide          = 8192
	maxPixels        = 16_000_000
	logoPrefix       = "data:image/png;base64,"
	backgroundPrefix = "data:image/jpeg;base64,"
)

var (
	color     = regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`)
	validID   = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
	errFormat = errors.New("Provide a brand or null and a list of background packs.")
	errBrand  = errors.New("Check the brand name, PNG logo, three hex colors and supported typefaces.")
	errPack   = errors.New("Use unique pack IDs and up to 20 named JPEG backgrounds per pack.")
	errSize   = errors.New("The entire library must fit within 14 MiB.")
)

type library struct {
	Brand json.RawMessage `json:"brand"`
	Packs []pack          `json:"packs"`
}

type brand struct {
	Name    string  `json:"name"`
	Logo    *string `json:"logo"`
	Accent  string  `json:"accent"`
	Ink     string  `json:"ink"`
	Paper   string  `json:"paper"`
	Heading string  `json:"heading,omitempty"`
	Font    string  `json:"font"`
}

type pack struct {
	ID          string       `json:"id"`
	Name        string       `json:"name"`
	Backgrounds []background `json:"backgrounds"`
}

type background struct {
	Name   string `json:"name"`
	Source string `json:"src"`
}

func decode(raw []byte, dest any) bool {
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	return d.Decode(dest) == nil && d.Decode(new(any)) == io.EOF
}

func validName(name string) bool {
	return strings.TrimSpace(name) != "" && len(name) <= 240 && len(utf16.Encode([]rune(name))) <= 80
}

// Check dimensions before allocating pixel storage. Only the requested codec
// may parse the bytes. A valid header alone does not establish a usable image.
func validImage(src, prefix string) bool {
	encoded, ok := strings.CutPrefix(src, prefix)
	if !ok || strings.ContainsAny(encoded, "\n\r") {
		return false
	}
	raw, err := base64.StdEncoding.Strict().DecodeString(encoded)
	if err != nil {
		return false
	}
	config, decodeImage := jpeg.DecodeConfig, jpeg.Decode
	if prefix == logoPrefix {
		config, decodeImage = png.DecodeConfig, png.Decode
	}
	cfg, err := config(bytes.NewReader(raw))
	if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > maxSide || cfg.Height > maxSide ||
		cfg.Width*cfg.Height > maxPixels {
		return false
	}
	img, err := decodeImage(bytes.NewReader(raw))
	return err == nil && img.Bounds().Dx() == cfg.Width && img.Bounds().Dy() == cfg.Height
}

func validate(raw []byte) ([]byte, error) {
	var lib library
	if !utf8.Valid(raw) || !decode(raw, &lib) || len(lib.Brand) == 0 || lib.Packs == nil || len(lib.Packs) > 10 {
		return nil, errFormat
	}
	if !bytes.Equal(lib.Brand, []byte("null")) {
		var b brand
		if !decode(lib.Brand, &b) || !validName(b.Name) || !color.MatchString(b.Accent) ||
			!color.MatchString(b.Ink) || !color.MatchString(b.Paper) || (b.Font != "Inter" && b.Font != "Montserrat" && b.Font != "LiberationSerif") ||
			(b.Heading != "" && b.Heading != "Inter" && b.Heading != "Montserrat" && b.Heading != "LiberationSerif") || b.Logo == nil || (*b.Logo != "" && !validImage(*b.Logo, logoPrefix)) {
			return nil, errBrand
		}
		lib.Brand, _ = json.Marshal(b)
	}
	seen := map[string]bool{}
	for _, p := range lib.Packs {
		if seen[p.ID] || !validID.MatchString(p.ID) || !validName(p.Name) || len(p.Backgrounds) < 1 || len(p.Backgrounds) > 20 {
			return nil, errPack
		}
		seen[p.ID] = true
		for _, bg := range p.Backgrounds {
			if !validName(bg.Name) || !validImage(bg.Source, backgroundPrefix) {
				return nil, errPack
			}
		}
	}
	data, err := json.Marshal(lib)
	if err != nil {
		return nil, errFormat
	}
	if len(data) > maxBytes {
		return nil, errSize
	}
	return data, nil
}
