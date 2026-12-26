package project

import (
	"strings"
	"unicode/utf16"
)

type Captions struct {
	Burn bool  `json:"burn"`
	Cues []Cue `json:"cues"`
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
	if t.Cues == nil || len(t.Cues) > 500 {
		return false
	}
	prev := 0
	for _, c := range t.Cues {
		if c.Start < prev || c.End <= c.Start || c.End > 300000 || strings.TrimSpace(c.Text) == "" || len(utf16.Encode([]rune(c.Text))) > 240 || strings.Contains(c.Text, "\r") || strings.Contains(c.Text, "-->") {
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
