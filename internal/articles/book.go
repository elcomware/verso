package articles

import (
	"regexp"
	"slices"
	"strings"
)

// Optional: legacy books use the original continuous single-column layout.
type bookLayout struct {
	Columns  int        `json:"columns"`
	Accent   string     `json:"accent"`
	Author   string     `json:"author"`
	Style    string     `json:"style"`
	Contents bool       `json:"toc"`
	Paper    string     `json:"paper,omitempty"`
	Cover    *bookCover `json:"cover,omitempty"`
}

type coverElement struct {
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

func (l coverElement) valid() bool {
	return option(l.Panel, "front", "back", "spine") && option(l.Kind, "text", "photo", "rule", "box", "ellipse") &&
		l.X >= 0 && l.X < 100 && l.Y >= 0 && l.Y < 100 && l.W >= 1 && l.W <= 100-l.X && l.H >= 1 && l.H <= 100-l.Y &&
		l.Size >= 8 && l.Size <= 120 && paperColor.MatchString(l.Ink) && short(l.Text, 320, true) && !strings.ContainsAny(l.Text, "\r\t") &&
		((l.Kind == "photo" && validPhoto(l.Src)) || (l.Kind != "photo" && l.Src == ""))
}

type bookCover struct {
	ISBN       string                 `json:"isbn,omitempty"`
	Positions  map[string]coverBounds `json:"positions,omitempty"`
	Elements   []coverElement         `json:"elements,omitempty"`
	Template   string                 `json:"template"`
	Font       string                 `json:"font"`
	Align      string                 `json:"align"`
	Graphic    string                 `json:"graphic"`
	Front      string                 `json:"front"`
	Back       string                 `json:"back"`
	Spine      string                 `json:"spine"`
	Ink        string                 `json:"ink"`
	BackInk    string                 `json:"backInk"`
	SpineInk   string                 `json:"spineInk"`
	Accent     string                 `json:"accent"`
	Title      string                 `json:"title"`
	Subtitle   string                 `json:"subtitle"`
	Byline     string                 `json:"byline"`
	SpineTitle string                 `json:"spineTitle"`
	Publisher  string                 `json:"publisher"`
	Blurb      string                 `json:"blurb"`
	SpineMM    int                    `json:"spineMM"`
	Scale      int                    `json:"scale"`
}

type printBlock struct {
	Division  string `json:"division,omitempty"`
	PageTitle string `json:"pageTitle,omitempty"`
	Part      string `json:"part,omitempty"`
	Role      string `json:"role,omitempty"`
	Mark      string `json:"mark,omitempty"`
	Rule      string `json:"rule,omitempty"`
	Bookmark  string `json:"bookmark,omitempty"`
	Accent    string `json:"accent,omitempty"`
	Columns   *int   `json:"columns,omitempty"`
}

var paperColor = regexp.MustCompile("^#[0-9a-fA-F]{6}$")

func option(value string, options ...string) bool { return slices.Contains(options, value) }
func (l *bookLayout) valid() bool {
	return l.Columns >= 1 && l.Columns <= 3 && paperColor.MatchString(l.Accent) && short(l.Author, 160, false) &&
		option(l.Style, "classic", "journal", "modern") && option(l.Paper, "", "A4", "A5", "Letter") && (l.Cover == nil || l.Cover.valid())
}
func (c *bookCover) valid() bool {
	if len(c.Elements) > 24 || !c.validPlacement() {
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
		if !paperColor.MatchString(ink) {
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
func (b *printBlock) valid() bool {
	return short(b.PageTitle, 100, false) && short(b.Division, 100, false) && option(b.Part, "", "front", "body", "back") && option(b.Role, "", "article", "law", "point", "section", "inset") &&
		option(b.Mark, "", "circle", "square", "diamond", "number", "check", "bar") && option(b.Rule, "", "solid", "double", "dotted", "dashed", "ornament") &&
		short(b.Bookmark, 72, false) && (b.Accent == "" || paperColor.MatchString(b.Accent)) && (b.Columns == nil || (*b.Columns >= 1 && *b.Columns <= 3))
}
