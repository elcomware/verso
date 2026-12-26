package project

import (
	"regexp"
	"strings"
	"unicode/utf16"
)

// A missing channel inherits the active size's caption. An explicit empty
// string is a deliberate blank. Pointers distinguish blanks from JSON null.
type ChannelCaptions map[string]map[string]*string

type ApprovedTerm struct {
	Kind  string `json:"kind"`
	Value string `json:"value"`
}
type ApprovedCopy []ApprovedTerm

func (cc ChannelCaptions) valid() bool {
	if len(cc) == 0 {
		return false
	}
	for lang, entries := range cc {
		if (lang != "en" && lang != "fr") || len(entries) == 0 {
			return false
		}
		for channel, caption := range entries {
			switch channel {
			case "instagram", "facebook", "linkedin", "tiktok", "youtube", "x", "pinterest", "threads", "whatsapp", "bluesky", "mastodon", "snapchat":
			default:
				return false
			}
			if caption == nil || len(*caption) > 16000 || utf16Size(*caption) > 4000 {
				return false
			}
		}
	}
	return true
}

func utf16Size(value string) int { return len(utf16.Encode([]rune(value))) }

var (
	postControl = regexp.MustCompile(`[\p{Cc}\p{Zl}\p{Zp}]`)
	postHashtag = regexp.MustCompile(`^#[\pL\pN_][\pL\pM\pN_]*$`)
	postMention = regexp.MustCompile(`(?i)^@[\pL\pN_][\pL\pM\pN_.-]*(?:@[a-z\d.-]+)?$`)
	postLink    = regexp.MustCompile(`(?i)^https://(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}(?:[/?#][^\s\pZ\\]*)?$`)
)

func (terms ApprovedCopy) valid() bool {
	if len(terms) == 0 || len(terms) > 50 {
		return false
	}
	seen := map[string]bool{}
	for _, term := range terms {
		v := term.Value
		if len(v) > 4096 || v == "" || strings.TrimSpace(v) != v || seen[v] || postControl.MatchString(v) {
			return false
		}
		seen[v] = true
		n := utf16Size(v)
		switch term.Kind {
		case "hashtag":
			if n > 80 || !postHashtag.MatchString(v) {
				return false
			}
		case "mention":
			if n > 128 || !postMention.MatchString(v) {
				return false
			}
		case "cta":
			if n > 240 {
				return false
			}
		case "link":
			if n > 1024 || !postLink.MatchString(v) {
				return false
			}
		default:
			return false
		}
	}
	return true
}
