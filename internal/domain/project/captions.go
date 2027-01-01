package project

import (
	"regexp"
	"strings"
	"unicode/utf16"

	"github.com/elcomware/verso/internal/domain/video"
)

type Captions struct {
	Burn  bool          `json:"burn"`
	Cues  []Cue         `json:"cues"`
	Style *CaptionStyle `json:"style,omitempty"`
}

// CaptionStyle is track-wide. Size is the pixel size for a 1080 px short edge.
type CaptionStyle struct {
	Font       string `json:"font"`
	Weight     int    `json:"weight"`
	Size       int    `json:"size"`
	Colour     string `json:"colour"`
	Background string `json:"background"`
	Opacity    int    `json:"opacity"`
	Position   string `json:"position"`
	Inset      int    `json:"inset"`
}

var captionColour = regexp.MustCompile("(?i)^#[0-9a-f]{6}$")

func (s *CaptionStyle) valid() bool {
	return s == nil || ((s.Font == "Inter" || s.Font == "DM Sans" || s.Font == "Mono") &&
		(s.Weight == 400 || s.Weight == 500 || s.Weight == 600 || s.Weight == 700) &&
		s.Size >= 18 && s.Size <= 96 && captionColour.MatchString(s.Colour) &&
		captionColour.MatchString(s.Background) && s.Opacity >= 0 && s.Opacity <= 100 &&
		(s.Position == "bottom" || s.Position == "middle" || s.Position == "top") &&
		s.Inset >= 0 && s.Inset <= 25)
}

type Cue struct {
	Start int    `json:"start"`
	End   int    `json:"end"`
	Text  string `json:"text"`
}

func (t *Captions) valid() bool {
	if t == nil {
		return true
	}
	if t.Cues == nil || len(t.Cues) > 500 || !t.Style.valid() {
		return false
	}
	prev := 0
	for _, c := range t.Cues {
		if c.Start < prev || c.End <= c.Start || c.End > video.MaxSeconds*1000 || strings.TrimSpace(c.Text) == "" || len(utf16.Encode([]rune(c.Text))) > 240 || strings.Contains(c.Text, "\r") || strings.Contains(c.Text, "-->") {
			return false
		}
		lines := strings.Split(c.Text, "\n")
		for i, line := range lines {
			if i > 0 && i < len(lines)-1 && strings.TrimSpace(line) == "" {
				return false
			}
		}
		prev = c.End
	}
	return true
}
