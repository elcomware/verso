// Package articles defines editable articles and books and their revision rules.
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

type BlockGroup struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

func (b Block) validGroups() bool {
	if len(b.Groups) > 4 {
		return false
	}
	for i, g := range b.Groups {
		if !ValidID(g.ID) || !short(g.Name, 60, false) || strings.TrimSpace(g.Name) == "" {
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

type Block struct {
	Groups     []BlockGroup `json:"groups,omitempty"`
	Print      *PrintBlock  `json:"print,omitempty"`
	ID         string       `json:"id"`
	Kind       string       `json:"kind"`
	Text       string       `json:"text"`
	URL        string       `json:"url,omitempty"`
	Alt        string       `json:"alt,omitempty"`
	Caption    string       `json:"caption,omitempty"`
	Transcript string       `json:"transcript,omitempty"`
	Rich       bool         `json:"rich,omitempty"`
	Runs       []Run        `json:"runs,omitempty"`
	Align      string       `json:"align,omitempty"`
	Font       string       `json:"font,omitempty"`
	Size       *int         `json:"size,omitempty"`
	Leading    *int         `json:"leading,omitempty"`
	Tone       string       `json:"tone,omitempty"`
	Cells      [][]string   `json:"cells,omitempty"`
	Featured   bool         `json:"featured,omitempty"`
	Placement  string       `json:"placement,omitempty"`
	Src        string       `json:"src,omitempty"`
}

type Summary struct {
	Layout      *BookLayout `json:"layout,omitempty"`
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

// Article is the stored document. Books share its block model and cannot be
// submitted to a publication queue. A missing kind denotes a legacy article.
type EditorialComment struct {
	ID       string `json:"id"`
	BlockID  string `json:"blockId"`
	Revision int64  `json:"revision"`
	Created  int64  `json:"created"`
	Anchor   string `json:"anchor"`
	Text     string `json:"text"`
	State    string `json:"state"`
}

type EditorialDetails struct {
	Author         string             `json:"author,omitempty"`
	Category       string             `json:"category,omitempty"`
	Date           string             `json:"date,omitempty"`
	Tags           []string           `json:"tags,omitempty"`
	Notes          string             `json:"notes,omitempty"`
	Comments       []EditorialComment `json:"comments,omitempty"`
	SocialCaptions map[string]string  `json:"socialCaptions,omitempty"`
}

// Private network caption drafts are plain text only. Empty text is a
// deliberate override; absent keys fall back to the source excerpt.
func validSocialCaptions(captions map[string]string) bool {
	if captions == nil {
		return true
	}
	if len(captions) == 0 || len(captions) > 12 {
		return false
	}
	for network, caption := range captions {
		switch network {
		case "instagram", "facebook", "linkedin", "tiktok", "youtube", "x", "pinterest", "threads", "whatsapp", "bluesky", "mastodon", "snapchat":
		default:
			return false
		}
		if !short(caption, 4000, true) {
			return false
		}
	}
	return true
}

func (d EditorialDetails) valid() bool {
	if !validSocialCaptions(d.SocialCaptions) {
		return false
	}
	if !short(d.Author, 160, false) || !short(d.Category, 100, false) || !short(d.Notes, 16000, true) || len(d.Tags) > 12 || len(d.Comments) > 100 {
		return false
	}
	if d.Date != "" {
		day, err := time.Parse("2006-01-02", d.Date)
		if err != nil || day.Year() < 1 || day.Year() > 9999 || day.Format("2006-01-02") != d.Date {
			return false
		}
	}
	seen := map[string]bool{}
	for _, tag := range d.Tags {
		key := strings.ToLower(tag)
		if tag == "" || strings.TrimSpace(tag) != tag || !short(tag, 60, false) || seen[key] {
			return false
		}
		seen[key] = true
	}
	comments := map[string]bool{}
	for _, c := range d.Comments {
		if !ValidID(c.ID) || !ValidID(c.BlockID) || comments[c.ID] || c.Revision < 0 || c.Revision > 9007199254740991 ||
			c.Created <= 0 || c.Created > 9007199254740991 || !short(c.Anchor, 160, true) ||
			!short(c.Text, 1200, true) || strings.TrimSpace(c.Text) == "" || (c.State != "open" && c.State != "resolved") {
			return false
		}
		comments[c.ID] = true
	}
	return true
}

type Article struct {
	Summary
	Editorial *EditorialDetails `json:"editorial,omitempty"`
	Blocks    []Block           `json:"blocks"`
}

type Decision struct {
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

// ValidID checks a document, block, group or account identifier.
func ValidID(id string) bool { return validID.MatchString(id) }

// ParseSite checks a CMS base address without making a network request.
func ParseSite(value string) (*url.URL, bool) { return address(value, true) }

// ParseLink checks a public link, allowing query parameters and fragments.
func ParseLink(value string) (*url.URL, bool) { return address(value, false) }

// Keep account names, parameters and fragments out of site bases. Only
// public-looking links are eligible for assembly. No DNS or network access.
func address(s string, site bool) (*url.URL, bool) {
	if len(s) > 2048 || strings.ContainsAny(s, "\\<>\"") || strings.IndexFunc(s, unicode.IsSpace) >= 0 || strings.IndexFunc(s, unicode.IsControl) >= 0 {
		return nil, false
	}
	u, err := url.Parse(s)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Host == "" || strings.HasSuffix(u.Host, ":") {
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

// ValidateDraft checks editable content and normalises a supplied timestamp.
func (a *Article) ValidateDraft() error { return a.validate(false) }

// ValidateSubmission additionally requires a complete, schedulable article.
func (a *Article) ValidateSubmission() error { return a.validate(true) }

// Drafts may be incomplete. Only the stricter submission pass can admit an
// article to review. All operations use the server's saved body and time.
func (a *Article) validate(complete bool) error {
	if a.Editorial != nil && (a.Kind == "book" || !a.Editorial.valid()) {
		return ErrInvalid
	}
	if a.Layout != nil && (a.Kind != "book" || !a.Layout.valid()) {
		return ErrInvalid
	}
	if a.Kind != "" && a.Kind != "article" && a.Kind != "book" ||
		a.Locale != "" && a.Locale != "en" && a.Locale != "fr" {
		return ErrInvalid
	}
	// Books use the same validated blocks and revision store, but never the
	// article submission, scheduling or CMS paths.
	if a.Kind == "book" && (complete || a.CMS != "manual" || a.Site != "" || a.Slug != "" || a.ScheduledAt != "") {
		return ErrInvalid
	}
	blockLimit := 200
	if a.Kind == "book" {
		blockLimit = 1200
	}
	if !ValidID(a.ID) || a.Revision < 0 || (a.CMS != "manual" && a.CMS != "wordpress" && a.CMS != "ghost") ||
		!short(a.Title, 300, false) || !short(a.Excerpt, 1000, true) || !short(a.Slug, 180, false) ||
		len(a.Site) > 2048 || !short(a.Site, 2048, false) || len(a.Zone) > 100 || len(a.Blocks) > blockLimit || a.Blocks == nil {
		return ErrInvalid
	}
	if strings.ContainsAny(a.Site, "@?#") {
		return ErrSite
	}
	if a.Zone != "" {
		if a.Zone == "Local" {
			return ErrSchedule
		}
		if _, err := time.LoadLocation(a.Zone); err != nil {
			return ErrSchedule
		}
	}
	if a.ScheduledAt != "" {
		at, err := time.Parse(time.RFC3339, a.ScheduledAt)
		if err != nil || at.UTC().Year() < 1 || at.UTC().Year() > 9999 {
			return ErrSchedule
		}
		a.ScheduledAt = at.UTC().Format(time.RFC3339Nano)
	}
	if complete {
		if strings.TrimSpace(a.Title) == "" || len(a.Blocks) == 0 || (a.Slug != "" && !validSlug.MatchString(a.Slug)) || (a.CMS == "ghost" && utf8.RuneCountInString(a.Excerpt) > 300) {
			return ErrContent
		}
		if _, ok := ParseSite(a.Site); !ok {
			return ErrSite
		}
		if a.ScheduledAt == "" || a.Zone == "" {
			return ErrSchedule
		}
	}
	seen := make(map[string]bool, len(a.Blocks))
	featured := false
	for _, b := range a.Blocks {
		if b.Print != nil && (a.Kind != "book" || !b.Print.valid() || (b.Print.PhotoPage && b.Kind != "image")) {
			return ErrContent
		}
		if !b.validGroups() || !ValidID(b.ID) || seen[b.ID] || (b.Featured && featured) || !b.valid(complete) {
			return ErrContent
		}
		featured = featured || b.Featured
		seen[b.ID] = true
	}
	return nil
}

// Revise derives the next document from the stored revision. Only a save may
// take a replacement body. Approval and publication always use the saved copy.
func (current Article) Revise(action string, d Decision, draft Article, now time.Time) (Article, error) {
	if d.Revision != current.Revision || current.Status == "confirmed" {
		return Article{}, ErrConflict
	}
	switch action {
	case "save":
		if draft.Revision != d.Revision || d.Revision > 0 && draft.ID != current.ID {
			return Article{}, ErrConflict
		}
		// A replacement body cannot manufacture an approval or receipt.
		draft.reset("draft")
		if err := draft.ValidateDraft(); err != nil {
			return Article{}, err
		}
		if d.Revision > 0 && (current.Kind == "book") != (draft.Kind == "book") {
			return Article{}, ErrConflict
		}
	case "delete":
		if current.Status != "draft" && current.Status != "cancelled" {
			return Article{}, ErrConflict
		}
		// The tombstone prevents an old tab approving an unrelated reused ID.
		draft = Article{Summary: Summary{ID: current.ID, Status: "deleted"}}
	default:
		draft = current
		if err := draft.change(action, d, now); err != nil {
			return Article{}, err
		}
	}
	draft.Revision = d.Revision + 1
	draft.Updated = now.UTC().Format(time.RFC3339Nano)
	return draft, nil
}

func (a *Article) reset(status string) {
	a.Status, a.By, a.Receipt = status, "", ""
}

func (a *Article) change(action string, d Decision, now time.Time) error {
	if d.By != "" && action != "approve" || d.Receipt != "" && action != "confirm" {
		return ErrInvalid
	}
	switch action {
	case "submit":
		if a.Status != "draft" {
			return ErrConflict
		}
		if err := a.ValidateSubmission(); err != nil {
			return err
		}
		due, _ := time.Parse(time.RFC3339, a.ScheduledAt)
		if due.Before(now.Add(-15 * time.Minute)) {
			return ErrSchedule
		}
		a.reset("awaiting")
	case "approve":
		if a.Status != "awaiting" {
			return ErrConflict
		}
		if err := a.ValidateSubmission(); err != nil {
			return err
		}
		by := strings.TrimSpace(d.By)
		if by == "" || !short(by, 120, false) {
			return ErrApproval
		}
		a.By, a.Status = by, "queued"
	case "reopen", "cancel":
		if a.Status != "queued" && a.Status != "awaiting" && !(action == "reopen" && a.Status == "cancelled") {
			return ErrConflict
		}
		if action == "reopen" {
			a.reset("draft")
		} else {
			a.reset("cancelled")
		}
	case "confirm":
		if a.Status != "queued" || a.By == "" {
			return ErrConflict
		}
		due, err := time.Parse(time.RFC3339, a.ScheduledAt)
		if err != nil || due.After(now) {
			return ErrSchedule
		}
		receipt := strings.TrimSpace(d.Receipt)
		if receipt != "" {
			site, ok := ParseSite(a.Site)
			link, valid := ParseLink(receipt)
			if !ok || !valid || !strings.EqualFold(site.Host, link.Host) {
				return ErrReceipt
			}
		}
		a.Status, a.Receipt = "confirmed", receipt
	default:
		return ErrInvalid
	}
	return nil
}
