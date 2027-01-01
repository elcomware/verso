package articles

import (
	"bytes"
	"encoding/base64"
	"image/jpeg"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf16"
)

// The range offsets match the DOM and canvas editors. Scale is an integer
// percentage of the enclosing text. Optional numbers reject an explicit zero.
type Run struct {
	From      int    `json:"from"`
	To        int    `json:"to"`
	Bold      bool   `json:"bold,omitempty"`
	Italic    bool   `json:"italic,omitempty"`
	Underline bool   `json:"underline,omitempty"`
	Strike    bool   `json:"strike,omitempty"`
	Ink       string `json:"ink,omitempty"`
	Highlight string `json:"highlight,omitempty"`
	Script    string `json:"script,omitempty"`
	Scale     *int   `json:"scale,omitempty"`
	Href      string `json:"href,omitempty"`
}

var hexColour = regexp.MustCompile(`^#[a-fA-F0-9]{6}$`)

func within(n *int, min, max int) bool {
	return n == nil || (*n >= min && *n <= max)
}

// TextOffsets maps UTF-16 positions to UTF-8 bytes for formatted blocks.
// A half-surrogate maps to -1 and cannot delimit a selection. The map avoids
// scanning a long passage again for each formatted range.
func TextOffsets(text string) []int {
	bounds := make([]int, 0, len(text)+1)
	for i, r := range text {
		bounds = append(bounds, i)
		if utf16.RuneLen(r) == 2 {
			bounds = append(bounds, -1)
		}
	}
	return append(bounds, len(text))
}

func (b Block) validRuns() bool {
	if len(b.Runs) == 0 {
		return true
	}
	if len(b.Runs) > 1000 {
		return false
	}
	bounds := TextOffsets(b.Text)
	end := 0
	for _, r := range b.Runs {
		if r.From < end || r.To <= r.From || r.To >= len(bounds) || bounds[r.From] < 0 || bounds[r.To] < 0 ||
			!within(r.Scale, 50, 300) || (r.Script != "" && r.Script != "sub" && r.Script != "super") ||
			(r.Ink != "" && !hexColour.MatchString(r.Ink)) || (r.Highlight != "" && !hexColour.MatchString(r.Highlight)) {
			return false
		}
		if r.Href != "" {
			if _, ok := ParseLink(strings.TrimSpace(r.Href)); !ok {
				return false
			}
		}
		end = r.To
	}
	return true
}

func validPhoto(src string) bool {
	const prefix = "data:image/jpeg;base64,"
	if len(src) > 600<<10 || !strings.HasPrefix(src, prefix) || strings.ContainsAny(src, "\r\n") {
		return false
	}
	buf, err := base64.StdEncoding.Strict().DecodeString(src[len(prefix):])
	if err != nil || !bytes.HasSuffix(buf, []byte{0xff, 0xd9}) {
		return false
	}
	// Inspect the dimensions without allocating a full decoded bitmap.
	cfg, err := jpeg.DecodeConfig(bytes.NewReader(buf))
	return err == nil && cfg.Width > 0 && cfg.Width <= 4096 && cfg.Height > 0 && cfg.Height <= 4096 && cfg.Width*cfg.Height <= 8_000_000
}

func (b Block) validTable(complete bool) bool {
	if len(b.Cells) < 1 || len(b.Cells) > 20 || len(b.Cells[0]) < 1 || len(b.Cells[0]) > 8 {
		return false
	}
	content := false
	for _, row := range b.Cells {
		if len(row) != len(b.Cells[0]) {
			return false
		}
		for _, cell := range row {
			if !short(cell, 500, true) {
				return false
			}
			content = content || strings.TrimSpace(cell) != ""
		}
	}
	return !complete || content
}

func (b Block) valid(complete bool) bool {
	if !short(b.Transcript, 16000, true) || (b.Transcript != "" && b.Kind != "audio" && b.Kind != "video") || !short(b.Text, 16000, true) || !short(b.Alt, 1000, false) || !short(b.Caption, 1000, false) ||
		len(b.URL) > 2048 || !short(b.URL, 2048, false) || !within(b.Size, 12, 96) || !within(b.Leading, 100, 240) {
		return false
	}
	switch b.Align {
	case "", "left", "center", "right", "justify":
	default:
		return false
	}
	switch b.Font {
	case "", "sans", "serif", "mono":
	default:
		return false
	}
	if b.Kind != "image" && (b.Featured || b.Src != "" && !validRecording(b.Kind, b.Src) || b.Placement != "") ||
		b.Kind != "table" && b.Cells != nil || b.Kind != "callout" && b.Tone != "" {
		return false
	}
	if b.URL != "" {
		if u, err := url.Parse(strings.TrimSpace(b.URL)); err == nil && u.User != nil {
			return false
		}
	}
	switch b.Kind {
	case "paragraph", "h2", "h3", "quote", "list", "ordered", "callout":
		switch b.Tone {
		case "", "info", "success", "warning", "note":
		default:
			return false
		}
		return b.validRuns() && (!complete || strings.TrimSpace(b.Text) != "")
	}
	if b.Rich || b.Runs != nil {
		return false
	}
	switch b.Kind {
	case "table":
		return b.validTable(complete)
	case "divider", "pagebreak":
		return true
	case "equation":
		return !complete || strings.TrimSpace(b.Text) != ""
	case "image":
		switch b.Placement {
		case "", "wide", "left", "right", "behind", "front":
		default:
			return false
		}
		if b.Src != "" && !validPhoto(b.Src) {
			return false
		}
	case "button", "video", "audio":
	default:
		return false
	}
	if !complete {
		return true
	}
	label := b.Alt
	if b.Kind == "button" {
		label = b.Text
	}
	if strings.TrimSpace(label) == "" {
		return false
	}
	link := strings.TrimSpace(b.URL)
	if b.Src != "" && link == "" {
		return true // May be approved for a manual handoff, never sent to a CMS.
	}
	_, ok := ParseLink(link)
	return ok
}
