package publishing

import (
	"errors"
	"time"
)

// Manual targets are routing labels for a person. They are never credentials
// or evidence of authority to deliver a post.
type Target struct {
	ID      string `json:"id"`
	Channel string `json:"channel"`
	Name    string `json:"name"`
	Handle  string `json:"handle"`
	Kind    string `json:"kind"`
}

type Occurrence struct {
	ID          string    `json:"id"`
	ScheduledAt time.Time `json:"scheduledAt"`
	LocalTime   string    `json:"localTime"`
}

var ErrTarget = errors.New("choose an available social profile for this destination")
var ErrSeries = errors.New("review 2 to 31 distinct future posts in calendar order")

// The first delivery owns the series ID. An explicit occurrence list makes
// the preview authoritative across daylight-saving boundaries and restarts.
func (s Snapshot) validateSeries(now time.Time, loc *time.Location, expires time.Time) error {
	if len(s.Following) == 0 {
		return nil
	}
	if s.Review == nil || s.Replaces != "" || len(s.Following) > 30 || !s.ScheduledAt.After(now) {
		return ErrSeries
	}
	seen := map[string]bool{s.ID: true}
	last := s.ScheduledAt
	for _, next := range s.Following {
		at := next.ScheduledAt
		if !validID.MatchString(next.ID) || seen[next.ID] || at.Year() > 9999 || !at.After(last) || at.Nanosecond() != 0 || at.Second() != 0 || next.LocalTime != at.In(loc).Format("2006-01-02T15:04") {
			return ErrSeries
		}
		if s.Auto && !at.Before(expires) {
			return ErrGrant
		}
		seen[next.ID] = true
		last = at
	}
	return nil
}

// CaptionRun is an inert style and literal text. Never persist or evaluate HTML.
// Manual paste must carry exactly the same words as the reviewed fallback.
type CaptionRun struct {
	Mark string `json:"mark"`
	Text string `json:"text"`
}

func (s Snapshot) validStyles() bool {
	if len(s.Styles) == 0 {
		return true
	}
	if s.Auto || len(s.Styles) > 1024 {
		return false
	}
	pos := 0
	for _, part := range s.Styles {
		switch part.Mark {
		case "text", "bold", "italic", "underline":
		default:
			return false
		}
		end := pos + len(part.Text)
		if pos == end || end > len(s.Caption) || s.Caption[pos:end] != part.Text {
			return false
		}
		pos = end
	}
	return pos == len(s.Caption)
}
