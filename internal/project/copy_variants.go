package project

import "unicode/utf16"

// CopyOverrides contains only explicitly detached fields. A blank local
// string is a deliberate edit, distinct from a missing value.
type CopyOverrides map[string]map[string]map[string]CopyVariant

type CopyVariant struct {
	Value *string `json:"value"`
	Runs  []Span  `json:"runs,omitempty"`
}

func (variants CopyOverrides) valid() bool {
	if len(variants) == 0 {
		return false
	}
	for format, words := range variants {
		if !validFormat(format) || len(words) == 0 {
			return false
		}
		for lang, fields := range words {
			if (lang != "en" && lang != "fr") || len(fields) == 0 {
				return false
			}
			for key, word := range fields {
				switch key {
				case "title", "label", "body", "footer":
				case "caption", "alt":
					if word.Runs != nil {
						return false
					}
				default:
					return false
				}
				if word.Value == nil || len(*word.Value) > 16000 || len(word.Runs) > 256 {
					return false
				}
				n := len(utf16.Encode([]rune(*word.Value)))
				if n > 4000 {
					return false
				}
				cursor := 0
				for _, span := range word.Runs {
					if span.From < cursor || span.To <= span.From || span.To > n || (span.Ink != "" && !hexInk.MatchString(span.Ink)) {
						return false
					}
					cursor = span.To
				}
			}
		}
	}
	return true
}
