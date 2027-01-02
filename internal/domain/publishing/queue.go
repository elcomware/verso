// Package publishing owns the publishing rules independently of HTTP, SQL and Wails.
package publishing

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
	Confirmed = "confirmed"
	MaxImage  = 8 << 20
	LateLimit = 15 * time.Minute
)

var (
	ErrAccess   = errors.New("check the plan, destination, queue capacity and scheduling permissions before posting")
	ErrPending  = errors.New("check the existing delivery with the provider before posting or handing off this design again")
	ErrCooldown = errors.New("provider rate limit in effect. Check the delivery for the earliest retry time")
	ErrReview   = errors.New("review the provider post and supply its matching account and receipt")
	ErrMissing  = errors.New("delivery not found")
	ErrConflict = errors.New("this delivery already exists or has changed. Refresh the queue")
	ErrInvalid  = errors.New("provide a unique ID, channel, project and valid PNG or JPEG")
	ErrConsent  = errors.New("confirm the configured account for automatic posting or choose manual handoff")
	ErrTime     = errors.New("check the date, time and time zone before scheduling")
	ErrSize     = errors.New("this image exceeds the channel limit")
	validID     = regexp.MustCompile("^[A-Za-z0-9_-]{1,80}$")
)

// ImageFrame is an internal, already rendered page. HTTP clients cannot
// attach an image sequence or submit its proof through the single-image route.
type ImageFrame struct {
	Kind, Alt string
	Data      []byte
}

// Snapshot is immutable once scheduled. An edit requires cancelling the old
// delivery and explicitly approving a replacement with a new ID.
type Snapshot struct {
	Images        []ImageFrame `json:"-"`
	ImageSetProof string       `json:"-"`
	Styles        []CaptionRun `json:"-"`
	Following     []Occurrence `json:"-"`
	ProfileID     string       `json:"-"`
	Target        *Target      `json:"-"`
	SeriesID      string       `json:"-"`

	GrantExpiry          time.Time       `json:"-"`
	Subject              string          `json:"-"`
	Review               *ApprovalSource `json:"review,omitempty"`
	Approved             bool            `json:"-"`
	Later                bool            `json:"-"`
	QueueLimit           int             `json:"-"`
	ID, Channel, Project string
	ScheduledAt          time.Time
	TimeZone, LocalTime  string
	Replaces             string                                      `json:"-"`
	RecordAttempt        func(context.Context, string, string) error `json:"-"`
	Caption, Alt, Image  string
	Auto                 bool
	Account              string
}
type ManualAlbumSummary struct {
	FrameCount        int        `json:"frameCount"`
	Fingerprint       string     `json:"fingerprint"`
	Approver          string     `json:"approver"`
	ArchivePreparedAt *time.Time `json:"archivePreparedAt,omitempty"`
}

type Delivery struct {
	ManualAlbum *ManualAlbumSummary `json:"manualAlbum,omitempty"`
	Styles      []CaptionRun        `json:"styles,omitempty"`
	Target      *Target             `json:"target,omitempty"`
	SeriesID    string              `json:"seriesId,omitempty"`
	Following   []Occurrence        `json:"following,omitempty"`

	ManualFallback bool       `json:"manualFallback,omitempty"`
	Approval       *Approval  `json:"approval,omitempty"`
	ID             string     `json:"id"`
	Channel        string     `json:"channel"`
	Project        string     `json:"project"`
	ScheduledAt    time.Time  `json:"scheduledAt"`
	TimeZone       string     `json:"timeZone"`
	LocalTime      string     `json:"localTime"`
	RetryAt        *time.Time `json:"retryAt,omitempty"`
	CheckedAt      *time.Time `json:"checkedAt,omitempty"`
	VerifiedAt     *time.Time `json:"verifiedAt,omitempty"`
	ConfirmedAt    *time.Time `json:"confirmedAt,omitempty"`
	ReplacedBy     string     `json:"replacedBy,omitempty"`
	Status         string     `json:"status"`
	Receipt        string     `json:"receipt"`
	ManualPostLink string     `json:"manualPostLink,omitempty"`
	Error          string     `json:"error"`
	Caption        string     `json:"caption"`
	Alt            string     `json:"alt"`
	Auto           bool       `json:"auto"`
	Account        string     `json:"account"`
}
type Channel struct {
	Accounts  []Connection `json:"accounts,omitempty"`
	ID        string       `json:"id"`
	Name      string       `json:"name"`
	Connected bool         `json:"connected"`
	Account   string       `json:"account"`
}

type Store interface {
	Profile(context.Context, string, string) (*Target, error)
	Threads
	ForHandoff(context.Context, string, time.Time) (Snapshot, error)
	CheckClaim(context.Context, Snapshot, time.Time) error
	Decide(context.Context, string, string, string, time.Time) (string, error)
	Schedule(context.Context, Snapshot, time.Time) error
	List(context.Context) ([]Delivery, error)
	Due(context.Context) (int, error)
	Cancel(context.Context, string) error
	ConfirmManual(context.Context, string, time.Time, string) error
	ForReplacement(context.Context, string) (Snapshot, error)
	Media(context.Context, string) (string, error)
	Claim(context.Context, string, time.Time) (Snapshot, error)
	Finish(context.Context, string, Outcome, time.Time) error
	Advance(context.Context, time.Time) error
	RecordAttempt(context.Context, string, Attempt) error
	ForReview(context.Context, string, time.Time) (Review, error)
	RecordReview(context.Context, string, Outcome, time.Time) error
}

type Outcome struct {
	BlockedBy              string
	Status, Receipt, Error string
	Cooldown               *Cooldown
}

// A provider can give an absolute reset date or a delay in seconds.
// A non-nil, empty cooldown asks the store to apply its default delay.
type Cooldown struct {
	Until time.Time
	Delay time.Duration
}

type Attempt struct {
	At            time.Time
	Author, Media string
}
type Review struct {
	ID, Subject                    string
	Channel, Account, Caption, Alt string
	Attempt
}

// Verifier only inspects an existing provider object. No missing or
// unrecognised response can prove that publication did not happen.
type Verifier interface {
	Verify(context.Context, Review, string) Outcome
}

type Publisher interface {
	Account() string
	Publish(context.Context, Snapshot, string, []byte) Outcome
}

type Queue struct {
	Additional map[string][]Publisher
	Grants     GrantSource
	// A zero allowance denies admission. The store enforces capacity atomically.
	Allowance   func(context.Context, string, bool, bool) int
	CanAutomate func(context.Context) bool
	Store       Store
	Providers   map[string]Publisher
	Now         func() time.Time
}

func destinations() []Channel {
	return []Channel{
		{ID: "mastodon", Name: "Mastodon"}, {ID: "bluesky", Name: "Bluesky"},
		{ID: "linkedin", Name: "LinkedIn"}, {ID: "instagram", Name: "Instagram"},
		{ID: "facebook", Name: "Facebook"}, {ID: "tiktok", Name: "TikTok"},
		{ID: "youtube", Name: "YouTube"}, {ID: "pinterest", Name: "Pinterest"},
		{ID: "x", Name: "X"}, {ID: "threads", Name: "Threads"}, {ID: "whatsapp", Name: "WhatsApp Status"},
	}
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
	if len(s.Images) > 0 || s.ImageSetProof != "" {
		// Each set needs its own reviewed delivery, including its exact date.
		if !s.Auto || s.Channel != "linkedin" || s.Review == nil || len(s.Following) != 0 ||
			!validProof.MatchString(s.ImageSetProof) || len(s.Images) == 0 {
			return Delivery{}, ErrApproval
		}
	}
	if s.Review != nil && !s.Review.valid(s.Auto) {
		return Delivery{}, ErrApproval
	}
	if !validID.MatchString(s.ID) || strings.TrimSpace(s.Project) == "" || len(s.Project) > 400 || len(s.Caption) > 32000 || len(s.Alt) > 8000 {
		return Delivery{}, ErrInvalid
	}
	known := false
	for _, ch := range destinations() {
		if s.Channel == ch.ID {
			known = true
			break
		}
	}
	if !known {
		return Delivery{}, ErrInvalid
	}
	if !s.validStyles() {
		return Delivery{}, ErrInvalid
	}
	s.Target = nil
	if s.ProfileID != "" {
		if s.Auto {
			return Delivery{}, ErrConsent
		}
		target, err := q.Store.Profile(ctx, s.ProfileID, s.Channel)
		if err != nil {
			return Delivery{}, err
		}
		s.Target = target
	}
	if s.Auto {
		if q.CanAutomate != nil && !q.CanAutomate(ctx) {
			return Delivery{}, ErrAccess
		}
		p := q.publisher(s.Channel, s.Account)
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
	s.Later = s.ScheduledAt.After(now)
	if q.Allowance != nil {
		s.QueueLimit = q.Allowance(ctx, s.Channel, s.Auto, s.Later)
		if s.QueueLimit < 1 {
			return Delivery{}, ErrAccess
		}
	}
	if s.ScheduledAt.Before(now.Add(-LateLimit)) || s.ScheduledAt.Year() > 9999 {
		return Delivery{}, ErrTime
	}
	if s.TimeZone == "" {
		s.TimeZone = "UTC"
	}
	if s.TimeZone == "Local" || len(s.TimeZone) > 100 {
		return Delivery{}, ErrTime
	}
	loc, err := time.LoadLocation(s.TimeZone)
	if err != nil {
		return Delivery{}, ErrTime
	}
	wall := s.ScheduledAt.In(loc).Format("2006-01-02T15:04")
	if s.LocalTime != "" && s.LocalTime != wall {
		return Delivery{}, ErrTime
	}
	s.LocalTime = wall
	kind, buf, err := imageData(s.Image)
	if err != nil {
		return Delivery{}, err
	}
	if s.Auto && s.Channel == "bluesky" && len(buf) > 2_000_000 {
		return Delivery{}, ErrSize
	}
	var expires time.Time
	if s.Auto {
		grant, ok := q.grant(s.Channel, s.Account, now)
		if !ok || !s.ScheduledAt.Before(grant.ExpiresAt) {
			return Delivery{}, ErrGrant
		}
		s.Subject = grant.Subject
		s.GrantExpiry = grant.ExpiresAt
		expires = grant.ExpiresAt
		if !grant.fits(kind, buf, s.Alt) {
			return Delivery{}, ErrMedia
		}
	}
	// Canonicalise ignored base64 line breaks so the same bytes from
	// wrapped and unwrapped exports share a revision.
	if strings.ContainsAny(s.Image, "\r\n") {
		s.Image = strings.NewReplacer("\r", "", "\n", "").Replace(s.Image)
	}
	if err = s.validateSeries(now, loc, expires); err != nil {
		return Delivery{}, err
	}
	if len(s.Following) > 0 {
		s.SeriesID = s.ID
	}
	if err = q.Store.Schedule(ctx, s, now); err != nil {
		return Delivery{}, err
	}
	status := Queued
	if s.Review != nil {
		status = Awaiting
	} else if !s.Auto && !s.ScheduledAt.After(now) {
		status = Manual
	}
	return Delivery{Styles: s.Styles, Target: s.Target, SeriesID: s.SeriesID, Following: s.Following, ID: s.ID, Channel: s.Channel, Project: s.Project, ScheduledAt: s.ScheduledAt, TimeZone: s.TimeZone, LocalTime: s.LocalTime, Status: status, Caption: s.Caption, Alt: s.Alt, Auto: s.Auto, Account: s.Account}, nil
}

// Replace queues a new approval for the same snapshot and destination. The
// store retires the previous approval atomically, only if still replaceable.
func (q Queue) Replace(ctx context.Context, oldID string, next Snapshot) (Delivery, error) {
	if next.ScheduledAt.IsZero() || !next.ScheduledAt.After(q.Now()) {
		return Delivery{}, ErrTime
	}
	original, err := q.Store.ForReplacement(ctx, oldID)
	if err != nil {
		return Delivery{}, err
	}
	if original.Auto != next.Auto || original.Account != next.Account {
		return Delivery{}, ErrConsent
	}
	original.ID, original.Replaces = next.ID, oldID
	original.ScheduledAt, original.TimeZone, original.LocalTime = next.ScheduledAt, next.TimeZone, next.LocalTime
	return q.Schedule(ctx, original)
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
	result := q.publishClaim(ctx, channel, s)
	if result.Status == Published && result.Receipt == "" {
		result = Outcome{Status: Unknown, Error: "Provider did not confirm delivery. Check the account before rescheduling."}
	}
	// The shutdown cancellation may have interrupted an external request.
	save, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	return q.Store.Finish(save, s.ID, result, q.Now().UTC())
}

// Reconcile requires the operator to identify a candidate on the original
// account and review its media. Only a matching provider read can resolve it.
// There is intentionally no "assume missing" switch or blind replay.
func (q Queue) Reconcile(ctx context.Context, id, account, receipt string, reviewed bool) (Outcome, error) {
	if !reviewed || !validID.MatchString(id) || account == "" || receipt == "" || len(receipt) > 2048 {
		return Outcome{}, ErrReview
	}
	r, err := q.Store.ForReview(ctx, id, q.Now().UTC())
	if err != nil {
		return Outcome{}, err
	}
	p := q.publisher(r.Channel, r.Account)
	verifier, ok := p.(Verifier)
	if !ok || r.Account != account || p.Account() != account {
		return Outcome{}, ErrReview
	}
	// A receipt lookup is a provider request. A previously saved attempt
	// cannot authorise contact after disconnection or an account change.
	grant, current := q.grant(r.Channel, r.Account, q.Now().UTC())
	if !current || grant.Subject != r.Subject {
		return Outcome{}, ErrGrant
	}
	lookup, cancel := context.WithTimeout(ctx, 25*time.Second)
	out := verifier.Verify(lookup, r, receipt)
	cancel()
	if out.Status != Published || out.Receipt != receipt {
		out = Outcome{Status: Unknown, Error: "Provider check inconclusive. Do not repost or hand off this design.", Cooldown: out.Cooldown}
	} else {
		out = Outcome{Status: Published, Receipt: receipt}
	}
	save, stop := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer stop()
	if err = q.Store.RecordReview(save, id, out, q.Now().UTC()); err != nil {
		return Outcome{}, err
	}
	return out, nil
}
