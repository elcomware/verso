package publishing

import (
	"regexp"
	"strings"
)

// A manual post address is a human-supplied note, not a provider receipt.
// Only support known direct HTTPS post paths on the delivery's own network.
// No redirects, arbitrary hosts, query strings (including tracking), fragments,
// credentials, percent escapes or network lookups are accepted.
var manualPostPaths = map[string]*regexp.Regexp{
	"instagram": regexp.MustCompile(`^https://(?:www\.)?instagram\.com/(?:p|reel)/[A-Za-z0-9_-]{1,64}/?$`),
	"linkedin":  regexp.MustCompile(`^https://www\.linkedin\.com/feed/update/urn:li:(?:share|ugcPost):[1-9][0-9]{0,39}/?$`),
	"facebook":  regexp.MustCompile(`^https://www\.facebook\.com/[1-9][0-9]{0,29}/posts/[1-9][0-9]{0,29}/?$`),
}

func ManualPostLink(channel, raw string) (string, error) {
	link := strings.TrimSpace(raw)
	if link == "" {
		return "", nil
	}
	grammar := manualPostPaths[channel]
	if len(link) > 256 || grammar == nil || !grammar.MatchString(link) {
		return "", ErrInvalid
	}
	return link, nil
}
