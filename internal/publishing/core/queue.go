// Package core owns the publishing rules independently of HTTP, SQL and Wails.
package core

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"regexp"
	"strings"
	"time"
)

const (
	Queued    = "queued"
	Sending   = "sending"
	Published = "published"
	Failed    = "failed"
	Unknown   = "unknown"
	Cancelled = "cancelled"
	Manual    = "manual"
	MaxImage  = 8 << 20
	LateLimit = 15 * time.Minute
)

var (
	ErrAccess   = errors.New("automatic publishing requires verified Pro access. Choose manual handoff or check your plan")
	ErrMissing  = errors.New("delivery not found")
	ErrConflict = errors.New("delivery already exists or can no longer be cancelled")
	ErrInvalid  = errors.New("provide a unique ID, channel, project and valid PNG or JPEG")
	ErrConsent  = errors.New("confirm the configured account for automatic posting or choose manual handoff")
	ErrTime     = errors.New("use an RFC3339 time with a zone, or leave it empty to send now")
	ErrSize     = errors.New("this image exceeds the channel limit")
	validID     = regexp.MustCompile("^[A-Za-z0-9_-]{1,80}$")
)

// Snapshot is immutable once scheduled. An edit requires cancelling the old
// delivery and explicitly approving a replacement with a new ID.
type Snapshot struct {
	ID, Channel, Project string
	ScheduledAt          time.Time
	Caption, Alt, Image  string
	Auto                 bool
	Account              string
}
type Delivery struct {
	ID          string    `json:"id"`
	Channel     string    `json:"channel"`
	Project     string    `json:"project"`
	ScheduledAt time.Time `json:"scheduledAt"`
	Status      string    `json:"status"`
	Receipt     string    `json:"receipt"`
	Error       string    `json:"error"`
	Caption     string    `json:"caption"`
	Alt         string    `json:"alt"`
	Auto        bool      `json:"auto"`
	Account     string    `json:"account"`
}
type Channel struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Connected bool   `json:"connected"`
	Account   string `json:"account"`
}

type Store interface {
	Schedule(context.Context, Snapshot, time.Time) error
	List(context.Context) ([]Delivery, error)
	Cancel(context.Context, string) error
	Media(context.Context, string) (string, error)
	Claim(context.Context, string, time.Time) (Snapshot, error)
	Finish(context.Context, string, Outcome, time.Time) error
	Advance(context.Context, time.Time) error
}

type Outcome struct{ Status, Receipt, Error string }

type Publisher interface {
	Account() string
	Publish(context.Context, Snapshot, string, []byte) Outcome
}

type Queue struct {
	CanAutomate func(context.Context) bool
	Store       Store
	Providers   map[string]Publisher
	Now         func() time.Time
}

func (q Queue) Channels() []Channel {
	channels := []Channel{
		{ID: "mastodon", Name: "Mastodon"}, {ID: "bluesky", Name: "Bluesky"},
		{ID: "linkedin", Name: "LinkedIn"}, {ID: "instagram", Name: "Instagram"},
		{ID: "facebook", Name: "Facebook"}, {ID: "tiktok", Name: "TikTok"},
		{ID: "youtube", Name: "YouTube"}, {ID: "pinterest", Name: "Pinterest"},
		{ID: "x", Name: "X"}, {ID: "threads", Name: "Threads"}, {ID: "whatsapp", Name: "WhatsApp Status"},
	}
	for i, ch := range channels {
		if p := q.Providers[ch.ID]; p != nil {
			channels[i].Account = p.Account()
			channels[i].Connected = p.Account() != ""
		}
	}
	return channels
}

// Verify the decoded format and upper bounds. Send the exact approved bytes.
func imageData(raw string) (string, []byte, error) {
	prefix, b64, ok := strings.Cut(raw, ",")
	if !ok || len(b64) > base64.StdEncoding.EncodedLen(MaxImage) {
		return "", nil, ErrInvalid
	}
	if prefix != "data:image/jpeg;base64" && prefix != "data:image/png;base64" {
		return "", nil, ErrInvalid
	}
	buf, err := base64.StdEncoding.Strict().DecodeString(b64)
	if err != nil || len(buf) > MaxImage {
		return "", nil, ErrInvalid
	}
	cfg, kind, err := image.DecodeConfig(bytes.NewReader(buf))
	if err != nil || prefix != "data:image/"+kind+";base64" || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > 8192 || cfg.Height > 8192 || cfg.Width*cfg.Height > 16_000_000 {
		return "", nil, ErrInvalid
	}
	if _, _, err = image.Decode(bytes.NewReader(buf)); err != nil {
		return "", nil, ErrInvalid
	}
	return "image/" + kind, buf, nil
}

func (q Queue) Schedule(ctx context.Context, s Snapshot) (Delivery, error) {
	if !validID.MatchString(s.ID) || strings.TrimSpace(s.Project) == "" || len(s.Project) > 400 || len(s.Caption) > 32000 || len(s.Alt) > 8000 {
		return Delivery{}, ErrInvalid
	}
	known := false
	for _, ch := range q.Channels() {
		if s.Channel == ch.ID {
			known = true
			break
		}
	}
	if !known {
		return Delivery{}, ErrInvalid
	}
	if s.Auto {
		if q.CanAutomate != nil && !q.CanAutomate(ctx) {
			return Delivery{}, ErrAccess
		}
		p := q.Providers[s.Channel]
		if p == nil || s.Account == "" || s.Account != p.Account() {
			return Delivery{}, ErrConsent
		}
	} else {
		s.Account = ""
	}
	now := q.Now().UTC()
	if s.ScheduledAt.IsZero() {
		s.ScheduledAt = now
	}
	s.ScheduledAt = s.ScheduledAt.UTC().Truncate(time.Millisecond)
	if s.ScheduledAt.Before(now.Add(-LateLimit)) || s.ScheduledAt.Year() > 9999 {
		return Delivery{}, ErrTime
	}
	_, buf, err := imageData(s.Image)
	if err != nil {
		return Delivery{}, err
	}
	if s.Auto && s.Channel == "bluesky" && len(buf) > 2_000_000 {
		return Delivery{}, ErrSize
	}
	if err = q.Store.Schedule(ctx, s, now); err != nil {
		return Delivery{}, err
	}
	status := Queued
	if !s.Auto && !s.ScheduledAt.After(now) {
		status = Manual
	}
	return Delivery{ID: s.ID, Channel: s.Channel, Project: s.Project, ScheduledAt: s.ScheduledAt, Status: status, Caption: s.Caption, Alt: s.Alt, Auto: s.Auto, Account: s.Account}, nil
}

// Dispatch attempts one post. A crash after claiming must never silently
// cause a duplicate. The store eventually marks stale claims unknown.
func (q Queue) Dispatch(ctx context.Context, channel string) error {
	s, err := q.Store.Claim(ctx, channel, q.Now().UTC())
	if errors.Is(err, ErrMissing) {
		return nil
	}
	if err != nil {
		return err
	}
	result := Outcome{Status: Failed, Error: "Account unavailable or changed. Review and schedule again."}
	p := q.Providers[s.Channel]
	if s.Auto && q.CanAutomate != nil && !q.CanAutomate(ctx) {
		result.Error = ErrAccess.Error()
	} else if s.Auto && s.Account != "" && p != nil && s.Account == p.Account() {
		kind, data, err := imageData(s.Image)
		if err != nil {
			result.Error = "Stored image cannot be read."
		} else {
			send, cancel := context.WithTimeout(ctx, 55*time.Second)
			result = p.Publish(send, s, kind, data)
			cancel()
		}
	}
	if result.Status == Published && result.Receipt == "" {
		result = Outcome{Status: Unknown, Error: "Provider did not confirm delivery. Check the account before rescheduling."}
	}
	// The shutdown cancellation may have interrupted an external request.
	save, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	return q.Store.Finish(save, s.ID, result, q.Now().UTC())
}
