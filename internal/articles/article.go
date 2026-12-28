// Package articles manages local editorial approval and manual handoff.
// No request to a CMS is sent by this package.
package articles

import (
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata"
	"unicode"
	"unicode/utf8"
)

type blockGroup struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

func (b block) validGroups() bool {
	if len(b.Groups) > 4 {
		return false
	}
	for i, g := range b.Groups {
		if !validID.MatchString(g.ID) || !short(g.Name, 60, false) || strings.TrimSpace(g.Name) == "" {
			return false
		}
		for _, prev := range b.Groups[:i] {
			if prev.ID == g.ID {
				return false
			}
		}
	}
	return true
}

type block struct {
	Groups    []blockGroup `json:"groups,omitempty"`
	Print     *printBlock  `json:"print,omitempty"`
	ID        string       `json:"id"`
	Kind      string       `json:"kind"`
	Text      string       `json:"text"`
	URL       string       `json:"url,omitempty"`
	Alt       string       `json:"alt,omitempty"`
	Caption   string       `json:"caption,omitempty"`
	Rich      bool         `json:"rich,omitempty"`
	Runs      []run        `json:"runs,omitempty"`
	Align     string       `json:"align,omitempty"`
	Font      string       `json:"font,omitempty"`
	Size      *int         `json:"size,omitempty"`
	Leading   *int         `json:"leading,omitempty"`
	Tone      string       `json:"tone,omitempty"`
	Cells     [][]string   `json:"cells,omitempty"`
	Featured  bool         `json:"featured,omitempty"`
	Placement string       `json:"placement,omitempty"`
	Src       string       `json:"src,omitempty"`
}

type summary struct {
	Layout      *bookLayout `json:"layout,omitempty"`
	ID          string      `json:"id"`
	Revision    int64       `json:"revision"`
	Kind        string      `json:"kind,omitempty"` // An absent kind is a legacy article.
	Locale      string      `json:"locale,omitempty"`
	Title       string      `json:"title"`
	Excerpt     string      `json:"excerpt"`
	Slug        string      `json:"slug"`
	Site        string      `json:"site"`
	CMS         string      `json:"cms"`
	ScheduledAt string      `json:"scheduledAt"`
	Zone        string      `json:"zone"`
	Status      string      `json:"status"`
	Updated     string      `json:"updated"`
	By          string      `json:"by,omitempty"`
	Receipt     string      `json:"receipt,omitempty"`
}

type article struct {
	summary
	Blocks []block `json:"blocks"`
}

type decision struct {
	Revision int64  `json:"revision"`
	By       string `json:"by,omitempty"`
	Receipt  string `json:"receipt,omitempty"`
}

var (
	validID   = regexp.MustCompile("^[a-zA-Z0-9_-]{1,64}$")
	validSlug = regexp.MustCompile("^[a-z0-9]+(-[a-z0-9]+)*$")
)

func short(s string, limit int, lines bool) bool {
	return utf8.RuneCountInString(s) <= limit && strings.IndexFunc(s, func(r rune) bool {
		return unicode.IsControl(r) && !(lines && (r == '\n' || r == '\t' || r == '\r'))
	}) < 0
}

// Keep account names, parameters and fragments out of site bases. Only
// public-looking links are eligible for assembly. No DNS or network access.
func address(s string, site bool) (*url.URL, bool) {
	if len(s) > 2048 || strings.ContainsAny(s, "\\<>\"") || strings.IndexFunc(s, unicode.IsSpace) >= 0 || strings.IndexFunc(s, unicode.IsControl) >= 0 {
		return nil, false
	}
	u, err := url.Parse(s)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Host == "" || strings.HasSuffix(u.Host, ":") || strings.HasSuffix(u.Host, ":") {
		return nil, false
	}
	host := strings.ToLower(u.Hostname())
	// A DNS suffix starts with a letter. Exclude numeric hosts even when
	// entered in a format browsers would normalise to an address.
	suffix := host[strings.LastIndexByte(host, '.')+1:]
	first, _ := utf8.DecodeRuneInString(suffix)
	if suffix == host || !unicode.IsLetter(first) || suffix == "localhost" || suffix == "local" {
		return nil, false
	}
	for _, part := range strings.Split(host, ".") {
		if part == "" || len(part) > 63 || strings.HasPrefix(part, "-") || strings.HasSuffix(part, "-") || strings.IndexFunc(part, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) && r != '-' }) >= 0 {
			return nil, false
		}
	}
	if u.Port() != "" {
		port, err := strconv.Atoi(u.Port())
		if err != nil || port < 1 || port > 65535 {
			return nil, false
		}
	}
	if site {
		if strings.ContainsAny(s, "?#") || strings.Contains(u.Path, "\\") {
			return nil, false
		}
		for _, part := range strings.Split(u.Path, "/") {
			if part == "." || part == ".." {
				return nil, false
			}
		}
	}
	return u, true
}

// Drafts may be incomplete. Only the stricter submission pass can admit an
// article to review. All operations use the server's saved body and time.
func (a *article) validate(complete bool) error {
	if a.Layout != nil && (a.Kind != "book" || !a.Layout.valid()) {
		return invalid
	}
	if a.Kind != "" && a.Kind != "article" && a.Kind != "book" ||
		a.Locale != "" && a.Locale != "en" && a.Locale != "fr" {
		return invalid
	}
	// Books use the same validated blocks and revision store, but never the
	// article submission, scheduling or CMS paths.
	if a.Kind == "book" && (complete || a.CMS != "manual" || a.Site != "" || a.Slug != "" || a.ScheduledAt != "") {
		return invalid
	}
	blockLimit := 200
	if a.Kind == "book" {
		blockLimit = 1200
	}
	if !validID.MatchString(a.ID) || a.Revision < 0 || (a.CMS != "manual" && a.CMS != "wordpress" && a.CMS != "ghost") ||
		!short(a.Title, 300, false) || !short(a.Excerpt, 1000, true) || !short(a.Slug, 180, false) ||
		len(a.Site) > 2048 || !short(a.Site, 2048, false) || len(a.Zone) > 100 || len(a.Blocks) > blockLimit || a.Blocks == nil {
		return invalid
	}
	if strings.ContainsAny(a.Site, "@?#") {
		return siteError
	}
	if a.Zone != "" {
		if a.Zone == "Local" {
			return scheduleError
		}
		if _, err := time.LoadLocation(a.Zone); err != nil {
			return scheduleError
		}
	}
	if a.ScheduledAt != "" {
		at, err := time.Parse(time.RFC3339, a.ScheduledAt)
		if err != nil || at.UTC().Year() < 1 || at.UTC().Year() > 9999 {
			return scheduleError
		}
		a.ScheduledAt = at.UTC().Format(time.RFC3339Nano)
	}
	if complete {
		if strings.TrimSpace(a.Title) == "" || len(a.Blocks) == 0 || (a.Slug != "" && !validSlug.MatchString(a.Slug)) || (a.CMS == "ghost" && utf8.RuneCountInString(a.Excerpt) > 300) {
			return contentError
		}
		if _, ok := address(a.Site, true); !ok {
			return siteError
		}
		if a.ScheduledAt == "" || a.Zone == "" {
			return scheduleError
		}
	}
	seen := make(map[string]bool, len(a.Blocks))
	featured := false
	for _, b := range a.Blocks {
		if b.Print != nil && (a.Kind != "book" || !b.Print.valid()) {
			return contentError
		}
		if !b.validGroups() || !validID.MatchString(b.ID) || seen[b.ID] || (b.Featured && featured) || !b.valid(complete) {
			return contentError
		}
		featured = featured || b.Featured
		seen[b.ID] = true
	}
	return nil
}

func (a *article) reset(status string) {
	a.Status, a.By, a.Receipt = status, "", ""
}

func (a *article) change(action string, d decision, now time.Time) error {
	if d.Revision != a.Revision || a.Status == "confirmed" {
		return conflict
	}
	if d.By != "" && action != "approve" || d.Receipt != "" && action != "confirm" {
		return invalid
	}
	switch action {
	case "submit":
		if a.Status != "draft" {
			return conflict
		}
		if err := a.validate(true); err != nil {
			return err
		}
		due, _ := time.Parse(time.RFC3339, a.ScheduledAt)
		if due.Before(now.Add(-15 * time.Minute)) {
			return scheduleError
		}
		a.reset("awaiting")
	case "approve":
		if a.Status != "awaiting" {
			return conflict
		}
		if err := a.validate(true); err != nil {
			return err
		}
		by := strings.TrimSpace(d.By)
		if by == "" || !short(by, 120, false) {
			return approvalError
		}
		a.By, a.Status = by, "queued"
	case "reopen", "cancel":
		if a.Status != "queued" && a.Status != "awaiting" && !(action == "reopen" && a.Status == "cancelled") {
			return conflict
		}
		if action == "reopen" {
			a.reset("draft")
		} else {
			a.reset("cancelled")
		}
	case "confirm":
		if a.Status != "queued" || a.By == "" {
			return conflict
		}
		due, err := time.Parse(time.RFC3339, a.ScheduledAt)
		if err != nil || due.After(now) {
			return scheduleError
		}
		receipt := strings.TrimSpace(d.Receipt)
		if receipt != "" {
			site, ok := address(a.Site, true)
			link, valid := address(receipt, false)
			if !ok || !valid || !strings.EqualFold(site.Host, link.Host) {
				return receiptError
			}
		}
		a.Status, a.Receipt = "confirmed", receipt
	default:
		return invalid
	}
	return nil
}
