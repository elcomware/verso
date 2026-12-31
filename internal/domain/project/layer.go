package project

import (
	"regexp"
	"strings"
	"unicode/utf16"

	"github.com/elcomware/verso/internal/domain/plans"
)

type Emphasis struct {
	Bold      *bool  `json:"bold,omitempty"`
	Italic    *bool  `json:"italic,omitempty"`
	Underline *bool  `json:"underline,omitempty"`
	Ink       string `json:"ink,omitempty"`
	Highlight string `json:"highlight,omitempty"`
	Strike    *bool  `json:"strike,omitempty"`
	Script    string `json:"script,omitempty"`
	Scale     *int   `json:"scale,omitempty"`
}

// Ranges are UTF-16 offsets as used by editor selections. Never accept
// arbitrary HTML or CSS from a portable project.
type Span struct {
	Typeface string `json:"typeface,omitempty"`
	From     int    `json:"from"`
	To       int    `json:"to"`
	Emphasis
}

type PhotoTrim struct {
	Left   float64 `json:"left"`
	Top    float64 `json:"top"`
	Right  float64 `json:"right"`
	Bottom float64 `json:"bottom"`
}

type PhotoTone struct {
	Exposure   int `json:"exposure"`
	Contrast   int `json:"contrast"`
	Warmth     int `json:"warmth"`
	Highlights int `json:"highlights"`
	Shadows    int `json:"shadows"`
}

func (p PhotoTone) valid() bool {
	for _, n := range [...]int{p.Exposure, p.Contrast, p.Warmth, p.Highlights, p.Shadows} {
		if n < -100 || n > 100 {
			return false
		}
	}
	return true
}

type PhotoFeather struct {
	X        float64 `json:"x"`
	Y        float64 `json:"y"`
	ToX      float64 `json:"toX"`
	ToY      float64 `json:"toY"`
	Strength float64 `json:"strength"`
}

// LayerWindow stores fractions of the scene, independent of clip trim and
// project size. Pointers distinguish an explicitly hidden cut [0,0) from an
// incomplete window. An omitted window shows the layer for the whole scene.
type LayerWindow struct {
	Start *float64 `json:"start"`
	End   *float64 `json:"end"`
}

type LayerFolder struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// A folder always has one name and one parent. This also rules out cycles
// while reading page-local ancestry from a portable project.
type folderEntry struct {
	name   string
	parent string
}

const maxFolderDepth = 8

func validFolder(id, name string) bool {
	return ValidID(id) && strings.TrimSpace(name) != "" && len(utf16.Encode([]rune(name))) <= 60
}

func (l Layer) validPath(index map[string]folderEntry) bool {
	if l.Ancestors != nil && (len(l.Ancestors) == 0 || len(l.Ancestors) >= maxFolderDepth) {
		return false
	}
	if l.FolderID == "" && l.FolderName == "" && l.Ancestors == nil {
		return l.HiddenBy == ""
	}
	parent := ""
	validVisibility := l.HiddenBy == ""
	for i := 0; i <= len(l.Ancestors); i++ {
		f := LayerFolder{ID: l.FolderID, Name: l.FolderName}
		if i < len(l.Ancestors) {
			f = l.Ancestors[i]
		}
		if !validFolder(f.ID, f.Name) {
			return false
		}
		record := folderEntry{f.Name, parent}
		if seen, ok := index[f.ID]; ok && seen != record {
			return false
		}
		index[f.ID] = record
		if l.Hidden && f.ID == l.HiddenBy {
			validVisibility = true
		}
		parent = f.ID
	}
	return validVisibility
}

type Palette map[string]string

// PenStroke stores normalised x/y pairs, not SVG or executable path data.
type PenStroke struct {
	Points []float64 `json:"points"`
	Width  float64   `json:"width"`
}

type Layer struct {
	Visual      *DataGraphic `json:"visual,omitempty"`
	Tone        *PhotoTone   `json:"tone,omitempty"`
	Interaction *Interaction `json:"interaction,omitempty"`
	Pen         *PenStroke   `json:"pen,omitempty"`
	LayerProperties
	Decoration     *string       `json:"decoration,omitempty"`
	Ancestors      []LayerFolder `json:"ancestors,omitempty"`
	Window         *LayerWindow  `json:"window,omitempty"`
	PhotoFit       string        `json:"photoFit,omitempty"`
	Mask           string        `json:"mask,omitempty"`
	FlipX          bool          `json:"flipX,omitempty"`
	FlipY          bool          `json:"flipY,omitempty"`
	Trim           *PhotoTrim    `json:"trim,omitempty"`
	Feather        *PhotoFeather `json:"feather,omitempty"`
	FolderID       string        `json:"folderId,omitempty"`
	FolderName     string        `json:"folderName,omitempty"`
	PhotoShade     bool          `json:"photoShade,omitempty"`
	TextBackground string        `json:"textBackground,omitempty"`
	CropX          *float64      `json:"cropX,omitempty"`
	CropY          *float64      `json:"cropY,omitempty"`
	Zoom           *float64      `json:"zoom,omitempty"`
	ID             string        `json:"id"`
	Kind           string        `json:"kind"`
	Name           string        `json:"name,omitempty"`
	LibraryItem    *string       `json:"libraryItem,omitempty"`
	LibraryPack    *string       `json:"libraryPack,omitempty"`
	CornerRadius   *float64      `json:"cornerRadius,omitempty"`
	StrokeWidth    *float64      `json:"strokeWidth,omitempty"`
	StrokeInk      *string       `json:"strokeInk,omitempty"`
	OutlineOnly    *bool         `json:"outlineOnly,omitempty"`
	Field          string        `json:"field,omitempty"`
	EN             string        `json:"en,omitempty"`
	FR             string        `json:"fr,omitempty"`
	Photo          string        `json:"photo,omitempty"`
	ElementID      int           `json:"elementId,omitempty"`
	ElementPaper   string        `json:"elementPaper,omitempty"`
	ElementPalette Palette       `json:"elementPalette,omitempty"`
	X              *float64      `json:"x,omitempty"`
	Y              *float64      `json:"y,omitempty"`
	W              *float64      `json:"w,omitempty"`
	H              *float64      `json:"h,omitempty"`
	Angle          float64       `json:"angle,omitempty"`
	Opacity        *float64      `json:"opacity,omitempty"`
	Size           *float64      `json:"size,omitempty"`
	Leading        *float64      `json:"leading,omitempty"`
	Tracking       *float64      `json:"tracking,omitempty"`
	Face           string        `json:"face,omitempty"`
	Align          string        `json:"align,omitempty"`
	Locked         bool          `json:"locked,omitempty"`
	Hidden         bool          `json:"hidden,omitempty"`
	HiddenBy       string        `json:"hiddenBy,omitempty"`
	Emphasis
	Runs map[string][]Span `json:"runs,omitempty"`
}

func bound(v *float64, low, high float64) bool {
	return v == nil || *v >= low && *v <= high
}

var libraryItem = regexp.MustCompile(`^(component|photo|pattern|graphic|preset|portrait|shape|template)\.[a-zA-Z0-9 ._-]{1,92}$`)

var hexInk = regexp.MustCompile("^#[A-Fa-f0-9]{6}$")

func (e Emphasis) valid() bool {
	return (e.Ink == "" || hexInk.MatchString(e.Ink)) &&
		(e.Highlight == "" || hexInk.MatchString(e.Highlight)) &&
		(e.Scale == nil || (*e.Scale >= 50 && *e.Scale <= 300)) &&
		(e.Script == "" || e.Script == "super" || e.Script == "sub")
}

func validSpans(runs []Span, text []uint16) bool {
	split := func(i int) bool {
		return i > 0 && i < len(text) && text[i] >= 0xdc00 && text[i] <= 0xdfff
	}
	cursor := 0
	for _, r := range runs {
		if (r.Typeface != "" && !ValidTypeface(r.Typeface)) || r.From < cursor || r.To <= r.From || r.To > len(text) || split(r.From) || split(r.To) || !r.Emphasis.valid() {
			return false
		}
		cursor = r.To
	}
	return true
}

func (p Page) validLayers() bool {
	fraction := func(v float64) bool { return v >= 0 && v <= 1 }
	if len(p.Layers) > 64 {
		return false
	}
	folders := map[string]folderEntry{}
	if !p.registerContainers(folders) {
		return false
	}
	seen := map[string]bool{}
	fields := map[string]bool{}
	for _, l := range p.Layers {
		if !l.validGraphic(p.Layers) || !l.validProperties() || !ValidID(l.ID) || seen[l.ID] || len(l.Name) > 240 || len(l.EN) > 16000 || len(l.FR) > 16000 {
			return false
		}
		if pen := l.Pen; pen != nil {
			if l.Kind != "line" || !(pen.Width > 0 && pen.Width <= 1) || len(pen.Points) < 4 || len(pen.Points) > 4096 || len(pen.Points)%2 != 0 {
				return false
			}
			for _, v := range pen.Points {
				if !fraction(v) {
					return false
				}
			}
		}
		seen[l.ID] = true
		if l.LibraryPack != nil && !plans.KnownPack(*l.LibraryPack) || l.LibraryItem != nil && !libraryItem.MatchString(*l.LibraryItem) {
			return false
		}
		if l.CornerRadius != nil || l.StrokeWidth != nil || l.StrokeInk != nil || l.OutlineOnly != nil {
			if (l.Kind != "box" && l.Kind != "ellipse") || !bound(l.CornerRadius, 0, 50) || !bound(l.StrokeWidth, 0, 50) ||
				(l.StrokeInk != nil && !hexInk.MatchString(*l.StrokeInk)) ||
				(l.OutlineOnly != nil && *l.OutlineOnly && (l.StrokeWidth == nil || *l.StrokeWidth == 0)) {
				return false
			}
		}
		if w := l.Window; w != nil && (w.Start == nil || w.End == nil || !fraction(*w.Start) || !fraction(*w.End) || *w.Start > *w.End) {
			return false
		}
		if l.PhotoShade && l.Kind != "box" {
			return false
		}
		if l.TextBackground != "" && (l.Kind != "text" || !hexInk.MatchString(l.TextBackground)) {
			return false
		}
		if !l.validPath(folders) {
			return false
		}
		// Toolkit IDs are permanent. Only the bundled catalogue supplies geometry.
		centreTint := false
		if l.Decoration != nil {
			if l.Kind != "box" || l.PhotoShade || l.CropX != nil || l.CropY != nil || l.Zoom != nil {
				return false
			}
			switch *l.Decoration {
			case "capsule", "panel", "current":
				centreTint = true
			case "grid", "footer", "halftone", "halftoneFine", "halftoneBand", "halftoneShort",
				"lowerDiagonal", "diagonalField", "taperedEdge", "wave", "swell", "halfDisc",
				"pinstripe", "pennant", "arc", "spark", "ticket", "rosette", "rail", "port", "echo":
			default:
				return false
			}
		}
		if l.ElementPaper != "" && ((!centreTint && l.Kind != "element") || !hexInk.MatchString(l.ElementPaper)) {
			return false
		}
		if l.Kind != "element" && (l.ElementID != 0 || l.ElementPalette != nil) {
			return false
		}
		switch l.Kind {
		case "element":
			if l.ElementID < 1 || l.ElementID > 244 || !hexInk.MatchString(l.Ink) ||
				l.CropX != nil || l.CropY != nil || l.Zoom != nil {
				return false
			}
			// The bundle owns geometry and original paints. Store a bounded,
			// sparse map of changed swatches only on full-colour illustrations.
			if l.ElementPalette != nil {
				if l.ElementID < 232 || len(l.ElementPalette) > 24 {
					return false
				}
				for from, to := range l.ElementPalette {
					if !hexInk.MatchString(from) || strings.ToUpper(from) != from || from == "#142F3A" || !hexInk.MatchString(to) {
						return false
					}
				}
			}
		case "text", "box", "ellipse", "line", "image", "brand":
		default:
			return false
		}
		// Existing photos are JPEG. Transparent PNG and WebP uploads are
		// rasterised to a bounded PNG before they enter a design.
		if l.Kind == "image" {
			if !strings.HasPrefix(l.Photo, "data:image/jpeg;base64,") && !validRaster(l.Photo, "png") {
				return false
			}
		} else if l.Photo != "" {
			return false
		}
		if l.Field != "" {
			if l.Kind != "text" || fields[l.Field] {
				return false
			}
			switch l.Field {
			case "label", "title", "body", "footer":
			default:
				return false
			}
			fields[l.Field] = true
		}
		if !l.Emphasis.valid() || l.Kind != "text" && (l.Highlight != "" || l.Strike != nil || l.Script != "" || l.Scale != nil) {
			return false
		}
		if l.Align != "" && l.Align != "left" && l.Align != "center" && l.Align != "right" {
			return false
		}
		if l.Face != "" && !ValidTypeface(l.Face) {
			return false
		}
		if l.Kind != "image" && (l.PhotoFit != "" || l.Mask != "" || l.FlipX || l.FlipY) ||
			(l.PhotoFit != "" && l.PhotoFit != "fit" && l.PhotoFit != "fill") ||
			(l.Mask != "" && l.Mask != "ellipse" && l.Mask != "round" && l.Mask != "diamond" && l.Mask != "leftHalf" && l.Mask != "rightHalf") {
			return false
		}
		if t := l.Trim; t != nil && (l.Kind != "image" || !fraction(t.Left) || !fraction(t.Right) || !fraction(t.Top) || !fraction(t.Bottom) || t.Left+t.Right > .98 || t.Top+t.Bottom > .98) {
			return false
		}
		if l.Tone != nil && (l.Kind != "image" || !l.Tone.valid()) {
			return false
		}
		if f := l.Feather; f != nil && (l.Kind != "image" || !fraction(f.X) || !fraction(f.Y) || !fraction(f.ToX) || !fraction(f.ToY) || !fraction(f.Strength) || f.X == f.ToX && f.Y == f.ToY) {
			return false
		}
		if !bound(l.CropX, 0, 1) || !bound(l.CropY, 0, 1) || !bound(l.Zoom, 1, 4) {
			return false
		}
		if !bound(l.X, 0, 1) || !bound(l.Y, 0, 1) || !bound(l.W, .01, 1) || !bound(l.H, .001, 1) || !bound(l.Size, 8, 400) || !bound(l.Opacity, 0, 1) || !bound(l.Tracking, -24, 24) || !bound(l.Leading, .8, 2.5) || l.Angle < -180 || l.Angle > 180 {
			return false
		}
		for lang, runs := range l.Runs {
			if (lang != "en" && lang != "fr") || len(runs) > 256 || l.Kind != "text" {
				return false
			}
			text, c := l.EN, p.EN
			if lang == "fr" {
				text, c = l.FR, p.FR
			}
			switch l.Field {
			case "title":
				text = c.Title
			case "label":
				text = c.Label
			case "body":
				text = c.Body
			case "footer":
				text = c.Footer
			}
			if !validSpans(runs, utf16.Encode([]rune(text))) {
				return false
			}
		}
	}
	return true
}
