// Package campaign plans explicit changes to controlled content without owning
// projects, approvals, release bytes, persistence or publishing authority.
package campaign

import (
	"errors"
	"regexp"
	"time"
	"unicode"
	"unicode/utf8"
)

var ErrInvalid = errors.New("invalid controlled campaign revision or field link")
var ErrConflict = errors.New("campaign or target revision changed; review again")
var identifier = regexp.MustCompile("^[a-zA-Z0-9_-]{1,64}$")

const maxRevision int64 = 9007199254740991

// A fact is either a locale-independent civil date or an explicitly authored
// bilingual message. No translation, formatting or text replacement is inferred.
type Fact struct {
	ID   string `json:"id"`
	Kind string `json:"kind"`
	Date string `json:"date,omitempty"`
	EN   string `json:"en,omitempty"`
	FR   string `json:"fr,omitempty"`
}
type Snapshot struct {
	ID       string `json:"id"`
	Revision int64  `json:"revision"`
	Facts    []Fact `json:"facts"`
}
type Size struct {
	Width  int `json:"width"`
	Height int `json:"height"`
}

// Link refers to an actual saved field, never a second editable copy of it.
// UnitID is a page, scene, article/book block or caption cue ID. Native
// adapters must verify its existence and the exact scope before admission.
type Link struct {
	ID              string `json:"id"`
	FactID          string `json:"factId"`
	ProjectID       string `json:"projectId"`
	ProjectRevision int64  `json:"projectRevision"`
	SourceRevision  int64  `json:"sourceRevision"`
	Format          string `json:"format"`
	UnitID          string `json:"unitId"`
	Scope           string `json:"scope,omitempty"`
	ParentPageID    string `json:"parentPageId,omitempty"`
	Field           string `json:"field"`
	Locale          string `json:"locale"`
	Size            *Size  `json:"size,omitempty"`
	Override        bool   `json:"override"`
	FrozenReleaseID string `json:"frozenReleaseId,omitempty"`
}

// Impact is review-only. Before/After are source values, NOT text patches.
// Frozen output and explicit overrides never receive an edit proposal.
type Impact struct {
	LinkID                  string `json:"linkId"`
	State                   string `json:"state"`
	Before                  string `json:"before"`
	After                   string `json:"after"`
	ExpectedProjectRevision int64  `json:"expectedProjectRevision"`
	ExpectedSourceRevision  int64  `json:"expectedSourceRevision"`
	ReapprovalRequired      bool   `json:"reapprovalRequired"`
}

func revision(v int64) bool { return v > 0 && v <= maxRevision }
func content(v string) bool {
	if !utf8.ValidString(v) || v == "" || utf8.RuneCountInString(v) > 4000 {
		return false
	}
	for _, r := range v {
		if unicode.IsControl(r) && r != '\n' && r != '\r' && r != '\t' {
			return false
		}
	}
	return true
}
func factValid(f Fact) bool {
	if !identifier.MatchString(f.ID) {
		return false
	}
	switch f.Kind {
	case "date":
		d, e := time.Parse("2006-01-02", f.Date)
		return e == nil && d.Year() > 0 && d.Format("2006-01-02") == f.Date && f.EN == "" && f.FR == ""
	case "message":
		return f.Date == "" && content(f.EN) && content(f.FR)
	}
	return false
}
func facts(s Snapshot) (map[string]Fact, error) {
	if !identifier.MatchString(s.ID) || !revision(s.Revision) || len(s.Facts) < 1 || len(s.Facts) > 256 {
		return nil, ErrInvalid
	}
	result := make(map[string]Fact, len(s.Facts))
	for _, f := range s.Facts {
		if !factValid(f) || result[f.ID].ID != "" {
			return nil, ErrInvalid
		}
		result[f.ID] = f
	}
	return result, nil
}
func (l Link) valid() bool {
	if !identifier.MatchString(l.ID) || !identifier.MatchString(l.FactID) || !identifier.MatchString(l.ProjectID) || !identifier.MatchString(l.UnitID) || !revision(l.ProjectRevision) || !revision(l.SourceRevision) || (l.Locale != "en" && l.Locale != "fr") || (l.FrozenReleaseID != "" && !identifier.MatchString(l.FrozenReleaseID)) {
		return false
	}
	visual := l.Format == "poster" || l.Format == "carousel" || l.Format == "infographic" || l.Format == "diagram" || l.Format == "video" || l.Format == "doodle" || l.Format == "animation2d" || l.Format == "animation3d"
	if visual {
		if l.Size == nil {
			return false
		}
		w, h := l.Size.Width, l.Size.Height
		if w < 128 || h < 128 || w > 4096 || h > 4096 || w > 4*h || h > 4*w {
			return false
		}
	} else if l.Size != nil {
		return false
	}
	switch l.Scope {
	case "layer":
		return visual && identifier.MatchString(l.ParentPageID) && l.Field == "text" && !l.Override
	case "block":
		return (l.Format == "article" || l.Format == "book") && l.ParentPageID == "" && l.Field == "text" && !l.Override && l.FrozenReleaseID == ""
	case "", "page":
		if l.ParentPageID != "" {
			return false
		}
		if l.Scope == "page" {
			if !visual {
				return false
			}
			switch l.Field {
			case "title", "label", "body", "footer", "caption", "alt":
			default:
				return false
			}
		}
	default:
		return false
	}
	switch l.Format {
	case "poster", "carousel", "infographic", "diagram":
		switch l.Field {
		case "title", "label", "body", "footer", "caption", "alt":
			return true
		}
	case "video", "doodle", "animation2d", "animation3d":
		switch l.Field {
		case "title", "label", "body", "footer", "caption", "alt", "narration", "subtitle":
			return true
		}
	case "article", "book":
		switch l.Field {
		case "title", "body", "excerpt", "caption":
			return true
		}
	}
	return false
}
func value(f Fact, locale string) string {
	if f.Kind == "date" {
		return f.Date
	}
	if locale == "fr" {
		return f.FR
	}
	return f.EN
}

// PlanChange only compares consecutive snapshots of one canonical source.
// Item removal/type change is intentionally not supported by this first
// correction workflow; that requires an explicit dependency migration.
func PlanChange(before, after Snapshot, links []Link) ([]Impact, error) {
	old, e := facts(before)
	if e != nil {
		return nil, e
	}
	next, e := facts(after)
	if e != nil {
		return nil, e
	}
	if before.ID != after.ID || after.Revision != before.Revision+1 {
		return nil, ErrConflict
	}
	if len(links) > 4096 || len(old) != len(next) {
		return nil, ErrInvalid
	}
	for id, f := range old {
		if next[id].Kind != f.Kind {
			return nil, ErrInvalid
		}
	}
	seen := map[string]bool{}
	out := []Impact{}
	for _, l := range links {
		if !l.valid() || seen[l.ID] || old[l.FactID].ID == "" || l.SourceRevision > before.Revision {
			return nil, ErrInvalid
		}
		seen[l.ID] = true
		previous, corrected := value(old[l.FactID], l.Locale), value(next[l.FactID], l.Locale)
		if previous == corrected {
			continue
		}
		state := "review"
		switch {
		case l.FrozenReleaseID != "":
			state = "frozen"
		case l.Override:
			state = "override"
		case l.SourceRevision != before.Revision:
			state = "conflict"
		}
		out = append(out, Impact{l.ID, state, previous, corrected, l.ProjectRevision, after.Revision, state == "review" || state == "conflict"})
	}
	return out, nil
}

// CheckReview guards the proposed review's existing source/project revision.
// It grants no permission to write and never changes approval or release.
func CheckReview(p Impact, currentSource, currentProject int64) error {
	if p.State != "review" || !revision(currentSource) || !revision(currentProject) || p.ExpectedSourceRevision != currentSource || p.ExpectedProjectRevision != currentProject {
		return ErrConflict
	}
	return nil
}
