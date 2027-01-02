package articles

import (
	"slices"
	"strings"
)

// Optional: legacy books use the original continuous single-column layout.
type ContentsOptions struct {
	Title        string `json:"title"`
	Include      string `json:"include"`
	Front        bool   `json:"front"`
	MatterGroups bool   `json:"matterGroups,omitempty"`
	Numbers      bool   `json:"numbers"`
	Links        bool   `json:"links"`
	List         string `json:"list"`
	Font         string `json:"font"`
	Leader       string `json:"leader"`
}

func (c *ContentsOptions) valid() bool {
	return short(c.Title, 100, false) && option(c.Include, "pages", "chapters", "sections") &&
		option(c.List, "plain", "numbered") && option(c.Font, "serif", "sans") && option(c.Leader, "none", "dots", "rule")
}

// BookMargins are measured in integer millimetres inside the trimmed paper.
// Missing margins keep the legacy format-dependent print defaults.
type BookMargins struct {
	Top     int  `json:"top"`
	Bottom  int  `json:"bottom"`
	Inside  int  `json:"inside"`
	Outside int  `json:"outside"`
	Mirror  bool `json:"mirror,omitempty"`
}

func (m *BookMargins) valid() bool {
	for _, n := range []int{m.Top, m.Bottom, m.Inside, m.Outside} {
		if n < 8 || n > 32 {
			return false
		}
	}
	return true
}

type BookLayout struct {
	Columns         int              `json:"columns"`
	Accent          string           `json:"accent"`
	Author          string           `json:"author"`
	Style           string           `json:"style"`
	Contents        bool             `json:"toc"`
	Paper           string           `json:"paper,omitempty"`
	Cover           *BookCover       `json:"cover,omitempty"`
	ContentsOptions *ContentsOptions `json:"contents,omitempty"`
	Margins         *BookMargins     `json:"margins,omitempty"`
}

type CoverElement struct {
	Panel string `json:"panel"`
	Kind  string `json:"kind"`
	X     int    `json:"x"`
	Y     int    `json:"y"`
	W     int    `json:"w"`
	H     int    `json:"h"`
	Ink   string `json:"ink"`
	Size  int    `json:"size"`
	Text  string `json:"text"`
	Src   string `json:"src,omitempty"`
}

func (l CoverElement) valid() bool {
	return option(l.Panel, "front", "back", "spine") && option(l.Kind, "text", "photo", "rule", "box", "ellipse") &&
		l.X >= 0 && l.X < 100 && l.Y >= 0 && l.Y < 100 && l.W >= 1 && l.W <= 100-l.X && l.H >= 1 && l.H <= 100-l.Y &&
		l.Size >= 8 && l.Size <= 120 && hexColour.MatchString(l.Ink) && short(l.Text, 320, true) && !strings.ContainsAny(l.Text, "\r\t") &&
		((l.Kind == "photo" && validPhoto(l.Src)) || (l.Kind != "photo" && l.Src == ""))
}

type BookCover struct {
	ISBN            string                 `json:"isbn,omitempty"`
	Positions       map[string]CoverBounds `json:"positions,omitempty"`
	Elements        []CoverElement         `json:"elements,omitempty"`
	FrontPhoto      string                 `json:"frontPhoto,omitempty"`
	FrontPhotoShade *int                   `json:"frontPhotoShade,omitempty"`
	Template        string                 `json:"template"`
	Font            string                 `json:"font"`
	Align           string                 `json:"align"`
	Graphic         string                 `json:"graphic"`
	Front           string                 `json:"front"`
	Back            string                 `json:"back"`
	Spine           string                 `json:"spine"`
	Ink             string                 `json:"ink"`
	BackInk         string                 `json:"backInk"`
	SpineInk        string                 `json:"spineInk"`
	Accent          string                 `json:"accent"`
	Title           string                 `json:"title"`
	Subtitle        string                 `json:"subtitle"`
	Byline          string                 `json:"byline"`
	SpineTitle      string                 `json:"spineTitle"`
	Publisher       string                 `json:"publisher"`
	Blurb           string                 `json:"blurb"`
	SpineMM         int                    `json:"spineMM"`
	Scale           int                    `json:"scale"`
}

type PrintBlock struct {
	Division    string `json:"division,omitempty"`
	MatterGroup string `json:"matterGroup,omitempty"`
	PageTitle   string `json:"pageTitle,omitempty"`
	PhotoPage   bool   `json:"photoPage,omitempty"`
	Part        string `json:"part,omitempty"`
	Role        string `json:"role,omitempty"`
	Mark        string `json:"mark,omitempty"`
	Rule        string `json:"rule,omitempty"`
	Bookmark    string `json:"bookmark,omitempty"`
	Accent      string `json:"accent,omitempty"`
	Columns     *int   `json:"columns,omitempty"`
}

func option(value string, options ...string) bool { return slices.Contains(options, value) }
func (l *BookLayout) valid() bool {
	return (l.ContentsOptions == nil || l.ContentsOptions.valid()) && (l.Margins == nil || l.Margins.valid()) && l.Columns >= 1 && l.Columns <= 3 && hexColour.MatchString(l.Accent) && short(l.Author, 160, false) &&
		option(l.Style, "classic", "journal", "modern") && option(l.Paper, "", "A4", "A5", "Letter") && (l.Cover == nil || l.Cover.valid())
}
func (c *BookCover) valid() bool {
	if len(c.Elements) > 24 || !c.validPlacement() || (c.FrontPhoto != "" && !validPhoto(c.FrontPhoto)) || (c.FrontPhotoShade != nil && (c.FrontPhoto == "" || *c.FrontPhotoShade < 0 || *c.FrontPhotoShade > 70)) {
		return false
	}
	photos := 0
	for _, item := range c.Elements {
		if !item.valid() {
			return false
		}
		if item.Kind == "photo" {
			photos++
			if photos > 2 {
				return false
			}
		}
	}
	for _, ink := range []string{c.Front, c.Back, c.Spine, c.Ink, c.BackInk, c.SpineInk, c.Accent} {
		if !hexColour.MatchString(ink) {
			return false
		}
	}
	for _, text := range []string{c.Title, c.Subtitle, c.Byline, c.SpineTitle, c.Publisher} {
		if !short(text, 160, false) {
			return false
		}
	}
	return option(c.Template, "folio", "atlas", "orbit", "bloom") && option(c.Font, "serif", "sans", "mono") && option(c.Align, "left", "center", "right") &&
		option(c.Graphic, "arch", "mountains", "orbits", "botanical", "none") && short(c.Blurb, 800, true) && !strings.ContainsAny(c.Blurb, "\r\t") &&
		c.SpineMM >= 4 && c.SpineMM <= 60 && c.Scale >= 60 && c.Scale <= 140
}
func (b *PrintBlock) valid() bool {
	return short(b.PageTitle, 100, false) && short(b.Division, 100, false) && short(b.MatterGroup, 100, false) && option(b.Part, "", "front", "body", "back") && option(b.Role, "", "article", "law", "point", "section", "inset") &&
		option(b.Mark, "", "circle", "square", "diamond", "number", "check", "bar") && option(b.Rule, "", "solid", "double", "dotted", "dashed", "ornament") &&
		short(b.Bookmark, 72, false) && (b.Accent == "" || hexColour.MatchString(b.Accent)) && (b.Columns == nil || (*b.Columns >= 1 && *b.Columns <= 3))
}
