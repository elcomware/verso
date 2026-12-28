package publishing

import (
	"bytes"
	"context"
	"errors"
	"image"
	"strings"
	"time"
)

// Grant is host evidence of the rights reviewed for one publishing identity.
// It contains no credential and is never accepted from the job request.
type Grant struct {
	Channel     string    `json:"channel"`
	Account     string    `json:"account"`
	Subject     string    `json:"subject"`
	Role        string    `json:"role"`
	Permissions []string  `json:"permissions"`
	Approved    bool      `json:"approved"`
	ExpiresAt   time.Time `json:"expiresAt"`
	MediaTypes  []string  `json:"mediaTypes"`
	MaxBytes    int       `json:"maxBytes"`
	MaxPixels   int       `json:"maxPixels"`
}

type GrantSource func(channel, account string) Grant

var (
	errClaim = errors.New("could not verify the approved post, consent or dispatch window. Review this delivery before scheduling a replacement")
	ErrGrant = errors.New("automatic publishing needs current account approval, permissions and media limits. Use manual handoff or review the connection")
	ErrMedia = errors.New("this post exceeds the approved media limits. Adjust the post or choose manual handoff")
)

func includes(list []string, value string) bool {
	for _, v := range list {
		if v == value {
			return true
		}
	}
	return false
}

func (g Grant) permits(channel, account string, now time.Time) bool {
	if !g.Approved || !g.ExpiresAt.After(now) || g.Channel != channel || g.Account != account || account == "" ||
		len(g.Subject) > 512 || strings.TrimSpace(g.Subject) != g.Subject || g.Subject == "" || g.MaxBytes <= 0 || g.MaxPixels <= 0 ||
		!(includes(g.MediaTypes, "image/jpeg") || includes(g.MediaTypes, "image/png")) {
		return false
	}
	has := func(permission string) bool { return includes(g.Permissions, permission) }
	switch channel {
	case "mastodon":
		return g.Role == "profile" && has("read:accounts") && has("write:media") && has("write:statuses")
	case "bluesky":
		return g.Role == "profile" && strings.HasPrefix(g.Subject, "did:") && has("com.atproto.repo.uploadBlob") && has("com.atproto.repo.createRecord")
	case "linkedin":
		if g.Subject != account {
			return false
		}
		if strings.HasPrefix(account, "urn:li:person:") {
			return g.Role == "member" && has("w_member_social")
		}
		return strings.HasPrefix(account, "urn:li:organization:") && g.Role == "administrator" && has("w_organization_social") && has("image-owner")
	case "facebook":
		return account == "Page "+g.Subject && g.Role == "CREATE_CONTENT" && has("pages_manage_posts") && has("pages_read_engagement") && has("pages_show_list")
	}
	return false
}

func (q Queue) grant(channel, account string, at time.Time) (Grant, bool) {
	p := q.publisher(channel, account)
	if p == nil || p.Account() != account || q.Grants == nil {
		return Grant{}, false
	}
	grant := q.Grants(channel, account)
	return grant, grant.permits(channel, account, at)
}

// imageData already enforces Studio's hard limits and decodes the entire file.
// An operator may lower the caps but cannot extend the adapter's limits.
func (g Grant) fits(kind string, data []byte, alt string) bool {
	if len(data) > g.MaxBytes || !includes(g.MediaTypes, kind) ||
		(g.Channel == "bluesky" && len(data) > 2_000_000) ||
		(g.Channel == "linkedin" && len([]rune(alt)) > 4086) {
		return false
	}
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	return err == nil && cfg.Width*cfg.Height <= g.MaxPixels
}

// Recheck the host grant and claim immediately before both upload and post.
// The issuer may have revoked the account while media was being processed.
func (q Queue) preflight(ctx context.Context, s Snapshot, kind string, data []byte) error {
	now := q.Now().UTC()
	if !s.Auto || !validID.MatchString(s.ID) || s.Account == "" || s.ScheduledAt.After(now) || s.ScheduledAt.Before(now.Add(-LateLimit)) {
		return ErrConsent
	}
	if s.Review != nil && (!s.Approved || !s.Review.valid(true)) {
		return ErrApproval
	}
	if err := q.Store.CheckClaim(ctx, s, now); err != nil {
		if errors.Is(err, ErrPending) {
			return ErrPending
		}
		return errClaim
	}
	if (q.CanAutomate != nil && !q.CanAutomate(ctx)) || (q.Allowance != nil && q.Allowance(ctx, s.Channel, true, s.Later) < 1) {
		return ErrAccess
	}
	g, ok := q.grant(s.Channel, s.Account, now)
	if !ok || s.Subject != g.Subject {
		return ErrGrant
	}
	if !g.fits(kind, data, s.Alt) {
		return ErrMedia
	}
	return nil
}

func (q Queue) publishClaim(ctx context.Context, channel string, s Snapshot) Outcome {
	if s.Channel != channel {
		return Outcome{Status: Failed, Error: errClaim.Error()}
	}
	kind, data, err := imageData(s.Image)
	if err != nil {
		return Outcome{Status: Failed, Error: "Stored image cannot be read."}
	}
	if err = q.preflight(ctx, s, kind, data); err != nil {
		return denied(err)
	}
	send, cancel := context.WithTimeout(ctx, 55*time.Second)
	defer cancel()
	var stopped error
	s.RecordAttempt = func(ctx context.Context, author, media string) error {
		stopped = q.preflight(ctx, s, kind, data)
		if stopped != nil {
			return stopped
		}
		return q.Store.RecordAttempt(ctx, s.ID, Attempt{At: q.Now().UTC(), Author: author, Media: media})
	}
	result := q.publisher(channel, s.Account).Publish(send, s, kind, data)
	if stopped != nil && result.Status == Failed {
		return denied(stopped)
	}
	return result
}

func denied(err error) Outcome {
	out := Outcome{Status: Failed, Error: err.Error()}
	switch err {
	case ErrPending:
		out.Status = Unknown
	case ErrGrant:
		out.BlockedBy = "grant"
	case ErrMedia:
		out.BlockedBy = "media"
	case ErrAccess:
		out.BlockedBy = "plan"
	}
	return out
}

// Handoff is a new manual job for a definite preflight refusal. Reuse the
// original approved creative and apply normal plan, duplicate and queue rules.
func (q Queue) Handoff(ctx context.Context, id, next string) (Delivery, error) {
	if !validID.MatchString(id) || !validID.MatchString(next) || id == next {
		return Delivery{}, ErrInvalid
	}
	v, err := q.Store.ForHandoff(ctx, id, q.Now().UTC())
	if err != nil {
		return Delivery{}, err
	}
	v.ID, v.Replaces = next, id
	return q.Schedule(ctx, v)
}
