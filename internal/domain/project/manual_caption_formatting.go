package project

import (
	"bytes"
	"encoding/json"
	"strings"
)

// Manual formatting is text-only project metadata. The publishing service
// continues to receive plain captions under its own delivery contract.
type CaptionPiece struct {
	Mark string `json:"mark"`
	Text string `json:"text"`
}
type CaptionFormatting map[string]map[string][]CaptionPiece

func (f *CaptionFormatting) UnmarshalJSON(raw []byte) error {
	type plain CaptionFormatting
	var v plain
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	if d.Decode(&v) != nil || !CaptionFormatting(v).valid() {
		return ErrInvalid
	}
	*f = CaptionFormatting(v)
	return nil
}

func (f CaptionFormatting) valid() bool {
	if len(f) == 0 {
		return false
	}
	for lang, scopes := range f {
		if (lang != "en" && lang != "fr") || len(scopes) == 0 || len(scopes) > 64 {
			return false
		}
		for scope, pieces := range scopes {
			if value, ok := strings.CutPrefix(scope, "channel:"); ok {
				// Use the same authoritative keys as the channel-caption validator.
				empty := ""
				if !(ChannelCaptions{lang: {value: &empty}}).valid() {
					return false
				}
			} else if value, ok := strings.CutPrefix(scope, "format:"); !ok || !validFormat(value) {
				return false
			}
			if len(pieces) == 0 || len(pieces) > 1024 {
				return false
			}
			total := 0
			styled := false
			for _, piece := range pieces {
				switch piece.Mark {
				case "bold", "italic", "underline":
					styled = true
				case "text":
				default:
					return false
				}
				if piece.Text == "" || len(piece.Text) > 16000 {
					return false
				}
				total += utf16Size(piece.Text)
				if total > 4000 {
					return false
				}
			}
			if !styled {
				return false
			}
		}
	}
	return true
}
