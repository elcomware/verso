package project

import (
	"regexp"
	"strings"
	"unicode/utf16"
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

func (l Layer) validPath(index map[string]folderEntry) bool {
	if l.Ancestors != nil && (len(l.Ancestors) == 0 || len(l.Ancestors) >= 8) {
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
		if !ValidID(f.ID) || strings.TrimSpace(f.Name) == "" || len(utf16.Encode([]rune(f.Name))) > 60 {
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

type Layer struct {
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
	Field          string        `json:"field,omitempty"`
	EN             string        `json:"en,omitempty"`
	FR             string        `json:"fr,omitempty"`
	Photo          string        `json:"photo,omitempty"`
	ElementID      int           `json:"elementId,omitempty"`
	ElementPaper   string        `json:"elementPaper,omitempty"`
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
	seen := map[string]bool{}
	fields := map[string]bool{}
	for _, l := range p.Layers {
		if !ValidID(l.ID) || seen[l.ID] || len(l.Name) > 240 || len(l.EN) > 16000 || len(l.FR) > 16000 {
			return false
		}
		seen[l.ID] = true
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
		if l.Kind != "element" && (l.ElementID != 0 || l.ElementPaper != "") {
			return false
		}
		switch l.Kind {
		case "element":
			if l.ElementID < 1 || l.ElementID > 230 || !hexInk.MatchString(l.Ink) ||
				(l.ElementPaper != "" && !hexInk.MatchString(l.ElementPaper)) ||
				l.CropX != nil || l.CropY != nil || l.Zoom != nil {
				return false
			}
		case "text", "box", "ellipse", "line", "image", "brand":
		default:
			return false
		}
		if l.Photo != "" && (l.Kind != "image" || !strings.HasPrefix(l.Photo, "data:image/jpeg;base64,")) {
			return false
		}
		if l.Kind == "image" && l.Photo == "" {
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
			(l.Mask != "" && l.Mask != "ellipse" && l.Mask != "round" && l.Mask != "diamond") {
			return false
		}
		if t := l.Trim; t != nil && (l.Kind != "image" || !fraction(t.Left) || !fraction(t.Right) || !fraction(t.Top) || !fraction(t.Bottom) || t.Left+t.Right > .98 || t.Top+t.Bottom > .98) {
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
