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

	"github.com/elcomware/verso/internal/domain/project"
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
	errBrand  = errors.New("Check the brand name, PNG logo, three role colors, up to 13 unique extra colors and supported typefaces.")
	errPack   = errors.New("Use unique pack IDs and up to 20 named JPEG backgrounds per pack.")
	errSize   = errors.New("The entire library must fit within 14 MiB.")
)

type studioIdentity struct {
	Wordmark string `json:"wordmark"`
	Logo     string `json:"logo"`
}

type library struct {
	Studio *studioIdentity `json:"studio,omitempty"`
	Brand  json.RawMessage `json:"brand"`
	Packs  []pack          `json:"packs"`
}

type brand struct {
	Name          string                   `json:"name"`
	Logo          *string                  `json:"logo"`
	Accent        string                   `json:"accent"`
	Ink           string                   `json:"ink"`
	Paper         string                   `json:"paper"`
	Heading       string                   `json:"heading,omitempty"`
	Font          string                   `json:"font"`
	ExtraSwatches []string                 `json:"extraSwatches,omitempty"`
	LabelStyle    *project.BrandLabelStyle `json:"labelStyle,omitempty"`
}

type pack struct {
	ID          string       `json:"id"`
	Version     *int32       `json:"version,omitempty"`
	Previous    *revision    `json:"previous,omitempty"`
	Name        string       `json:"name"`
	Backgrounds []background `json:"backgrounds"`
}

// Retain one validated snapshot, never a recursive chain of imports.
type revision struct {
	Version     int32        `json:"version"`
	Name        string       `json:"name"`
	Backgrounds []background `json:"backgrounds"`
}

func (r revision) valid() bool {
	if r.Version < 1 || !validName(r.Name) || len(r.Backgrounds) < 1 || len(r.Backgrounds) > 20 {
		return false
	}
	for _, bg := range r.Backgrounds {
		if !validName(bg.Name) || !validImage(bg.Source, backgroundPrefix) {
			return false
		}
	}
	return true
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

func parseBrand(raw []byte) (brand, error) {
	var b brand
	if !decode(raw, &b) || !validName(b.Name) || !color.MatchString(b.Accent) ||
		!color.MatchString(b.Ink) || !color.MatchString(b.Paper) || !project.ValidTypeface(b.Font) || !project.ValidExtraSwatches([]string{b.Ink, b.Accent, b.Paper}, b.ExtraSwatches) ||
		(b.Heading != "" && !project.ValidTypeface(b.Heading)) || !project.ValidBrandLabelStyle(b.LabelStyle) || b.Logo == nil || (*b.Logo != "" && !validImage(*b.Logo, logoPrefix)) {
		return brand{}, errBrand
	}
	return b, nil
}

func validate(raw []byte) ([]byte, error) {
	var lib library
	if !utf8.Valid(raw) || !decode(raw, &lib) || len(lib.Brand) == 0 || lib.Packs == nil || len(lib.Packs) > 10 {
		return nil, errFormat
	}
	if v := lib.Studio; v != nil && (!validName(v.Wordmark) || len(utf16.Encode([]rune(v.Wordmark))) > 36 || len(v.Logo) > 600000 || (v.Logo != "" && !validImage(v.Logo, logoPrefix))) {
		return nil, errors.New("Use a workspace name of 1–36 characters and a valid PNG logo under 600 kB.")
	}
	if !bytes.Equal(lib.Brand, []byte("null")) {
		b, err := parseBrand(lib.Brand)
		if err != nil {
			return nil, err
		}
		lib.Brand, _ = json.Marshal(b)
	}
	seen := map[string]bool{}
	for _, p := range lib.Packs {
		version := int32(1) // Original libraries omitted the version.
		if p.Version != nil {
			version = *p.Version
		}
		current := revision{version, p.Name, p.Backgrounds}
		if seen[p.ID] || !validID.MatchString(p.ID) || !current.valid() ||
			(p.Previous != nil && (p.Previous.Version >= version || !p.Previous.valid())) {
			return nil, errPack
		}
		seen[p.ID] = true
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
