package publishing

import (
	"regexp"
	"strings"
	"time"
	"unicode"
)

var publicID = regexp.MustCompile(`^@?[[:alnum:]_.+-][[:alnum:]_.@+:-]{0,149}$`)

// ValidateProfile normalises a manual destination and checks its channel-specific kind.
func ValidateProfile(v Target) (Target, error) {
	v.Handle = strings.TrimSpace(v.Handle)
	v.Name = strings.TrimSpace(v.Name)
	if v.ID != "" || v.Name == "" || len(v.Name) > 160 || strings.IndexFunc(v.Name, func(c rune) bool { return unicode.IsControl(c) || unicode.Is(unicode.Cf, c) }) != -1 || !publicID.MatchString(v.Handle) {
		return v, ErrTarget
	}
	switch v.Channel {
	case "facebook":
		if v.Kind != "page" {
			return v, ErrTarget
		}
	case "linkedin":
		if v.Kind != "organisation" && v.Kind != "profile" {
			return v, ErrTarget
		}
	case "pinterest":
		if v.Kind != "board" {
			return v, ErrTarget
		}
	case "youtube":
		if v.Kind != "channel" {
			return v, ErrTarget
		}
	case "instagram", "bluesky", "mastodon", "whatsapp", "threads", "x", "tiktok":
		if v.Kind != "profile" {
			return v, ErrTarget
		}
	default:
		return v, ErrTarget
	}
	return v, nil
}

// ConnectionKey binds a requested disconnect to the exact grant shown to the user.
type ConnectionKey struct {
	Channel, Account, Subject string
	ExpiresAt                 time.Time
}

func (k ConnectionKey) Current(q Queue) bool {
	for _, ch := range q.Channels() {
		if ch.ID != k.Channel {
			continue
		}
		for _, c := range ch.Accounts {
			if c.Account == k.Account && c.Subject == k.Subject && c.ExpiresAt.Equal(k.ExpiresAt) {
				return true
			}
		}
	}
	return false
}
