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

// Brand and Background are page snapshots. Custom typefaces are referenced
// by content ID. Projects never embed private font files.
type BrandLabelStyle struct {
	Face string `json:"face"`
	Bold *bool  `json:"bold"`
}

func ValidBrandLabelStyle(s *BrandLabelStyle) bool {
	return s == nil || (ValidTypeface(s.Face) && s.Bold != nil)
}

type Brand struct {
	Name          string           `json:"name"`
	Logo          string           `json:"logo"`
	Accent        string           `json:"accent"`
	Ink           string           `json:"ink"`
	Paper         string           `json:"paper"`
	Heading       string           `json:"heading,omitempty"`
	Font          string           `json:"font"`
	ExtraSwatches []string         `json:"extraSwatches,omitempty"`
	LabelStyle    *BrandLabelStyle `json:"labelStyle,omitempty"`
}

type Background struct {
	Name string `json:"name"`
	Src  string `json:"src"`
}

// ValidBrandSnapshot reuses the portable native brand validator.
func ValidBrandSnapshot(b Brand) bool { return b.valid() }

func (b Brand) valid() bool {
	return validAssetName(b.Name) && ValidTypeface(b.Font) &&
		(b.Heading == "" || ValidTypeface(b.Heading)) && ValidBrandLabelStyle(b.LabelStyle) && hexInk.MatchString(b.Accent) && hexInk.MatchString(b.Ink) && hexInk.MatchString(b.Paper) &&
		(b.Logo == "" || validRaster(b.Logo, "png")) && ValidExtraSwatches([]string{b.Ink, b.Accent, b.Paper}, b.ExtraSwatches)
}

// ValidExtraSwatches applies the same optional portable palette constraint to
// saved library kits, release revisions and embedded page snapshots.
func ValidExtraSwatches(roles, extra []string) bool {
	if len(extra) > 13 {
		return false
	}
	seen := map[string]bool{}
	for _, role := range roles {
		seen[strings.ToLower(role)] = true
	}
	for _, hex := range extra {
		key := strings.ToLower(hex)
		if !hexInk.MatchString(hex) || seen[key] {
			return false
		}
		seen[key] = true
	}
	return true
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
