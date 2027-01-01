package publishing

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// ManualAlbumReviewInput is a closed, host-internal review request, not a wire
// request or queue Snapshot. It intentionally has no Auto, Account, Series,
// Replacement, cover-only image, styled-caption, or provider-consent fields.
// Target must be an authoritative saved manual target, not a client-asserted
// connected identity. The future admission transaction must re-read it.
type ManualAlbumReviewInput struct {
	ID, Project, Caption, Audience string
	Target                         Target
	ScheduledAt                    time.Time
	TimeZone, LocalTime            string
}

// ManualAlbumReviewRecord is the immutable candidate's value projection.
// An ordered creative digest detects duplicate content even when a project
// is copied or revised. The review fingerprint separately includes the
// exact source, destination, delivery and date. Neither is proof of access.
type ManualAlbumReviewRecord struct {
	Version       int               `json:"version"`
	ID            string            `json:"id"`
	Project       string            `json:"project"`
	Caption       string            `json:"caption"`
	Audience      string            `json:"audience"`
	Target        Target            `json:"target"`
	ScheduledMS   int64             `json:"scheduledMs"`
	TimeZone      string            `json:"timeZone"`
	LocalTime     string            `json:"localTime"`
	Source        ManualAlbumSource `json:"source"`
	FrameCount    int               `json:"frameCount"`
	ArtifactProof string            `json:"artifactProof"`
	CreativeProof string            `json:"creativeProof"`
	Fingerprint   string            `json:"fingerprint,omitempty"`
}

type ManualAlbumReview struct {
	record     ManualAlbumReviewRecord
	preparedAt time.Time
}

func (r ManualAlbumReview) Record() ManualAlbumReviewRecord {
	result := r.record
	result.Source.PageIDs = slices.Clone(result.Source.PageIDs)
	return result
}

func albumReviewDigest(data any) (string, error) {
	raw, err := json.Marshal(data)
	if err != nil {
		return "", err
	}
	digest := sha256.Sum256(raw)
	return hex.EncodeToString(digest[:]), nil
}

// PrepareManualAlbumReview can prepare a local candidate only, with no queue,
// persistence, permission, receipt or network access. Initial scope is a
// named manual LinkedIn destination (the approved 07.13 example); admitting
// other channels requires an explicit tested product decision.
func PrepareManualAlbumReview(album ManualAlbum, input ManualAlbumReviewInput, now time.Time) (ManualAlbumReview, error) {
	manifest, err := validatedManualAlbumManifest(album)
	if err != nil {
		return ManualAlbumReview{}, err
	}
	if !validID.MatchString(input.ID) || strings.TrimSpace(input.Project) == "" || len(input.Project) > 400 || !utf8.ValidString(input.Project) || len(input.Caption) > 32000 || !utf8.ValidString(input.Caption) {
		return ManualAlbumReview{}, ErrInvalid
	}
	if input.Audience != "public" && input.Audience != "limited" {
		return ManualAlbumReview{}, ErrApproval
	}
	target := input.Target
	if target.Channel != "linkedin" || !validID.MatchString(target.ID) || !utf8.ValidString(target.Name) || !utf8.ValidString(target.Handle) {
		return ManualAlbumReview{}, ErrTarget
	}
	target.ID = ""
	normalized, err := ValidateProfile(target)
	if err != nil || normalized != target {
		return ManualAlbumReview{}, ErrTarget
	}
	if now.IsZero() || input.ScheduledAt.IsZero() || input.TimeZone == "" || input.TimeZone == "Local" || len(input.TimeZone) > 100 {
		return ManualAlbumReview{}, ErrTime
	}
	at := input.ScheduledAt.UTC().Truncate(time.Millisecond)
	if at.Before(now.Add(-LateLimit)) || at.Year() > 9999 {
		return ManualAlbumReview{}, ErrTime
	}
	loc, err := time.LoadLocation(input.TimeZone)
	if err != nil || input.LocalTime != at.In(loc).Format("2006-01-02T15:04") {
		return ManualAlbumReview{}, ErrTime
	}
	// Do not include source identifiers, review labels, scheduling or target
	// metadata in the content digest. Duplicate/pending creative detection must
	// not be bypassable by copying/renaming/revising the same artwork.
	type creativeFrame struct{ Kind, Alt, SHA256 string }
	ordered := make([]creativeFrame, len(manifest.Frames))
	for i, f := range manifest.Frames {
		ordered[i] = creativeFrame{f.Kind, f.Alt, f.SHA256}
	}
	creative, err := albumReviewDigest([]any{"manual-album-creative-v1", input.Caption, ordered})
	if err != nil {
		return ManualAlbumReview{}, err
	}
	r := ManualAlbumReviewRecord{Version: 1, ID: input.ID, Project: input.Project, Caption: input.Caption, Audience: input.Audience, Target: input.Target, ScheduledMS: at.UnixMilli(), TimeZone: input.TimeZone, LocalTime: input.LocalTime, Source: manifest.Source, FrameCount: len(manifest.Frames), ArtifactProof: manifest.Proof, CreativeProof: creative}
	r.Fingerprint, err = albumReviewDigest([]any{"manual-album-review-v1", r})
	if err != nil {
		return ManualAlbumReview{}, err
	}
	return ManualAlbumReview{record: r, preparedAt: now.UTC()}, nil
}

// ManualAlbumAcknowledgement is local typed-name evidence only. It is never
// a permission, state transition, provider approval or posted receipt.
type ManualAlbumAcknowledgement struct {
	Fingerprint    string    `json:"fingerprint"`
	Approver       string    `json:"approver"`
	AcknowledgedAt time.Time `json:"acknowledgedAt"`
}

func (r ManualAlbumReview) Acknowledge(fingerprint, name string, reviewed bool, now time.Time) (ManualAlbumAcknowledgement, error) {
	name = strings.TrimSpace(name)
	if !reviewed || !validProof.MatchString(fingerprint) || fingerprint != r.record.Fingerprint || now.IsZero() || now.Before(r.preparedAt) || name == "" || len(name) > 240 || !utf8.ValidString(name) || strings.IndexFunc(name, func(c rune) bool { return unicode.IsControl(c) || unicode.Is(unicode.Cf, c) }) != -1 {
		return ManualAlbumAcknowledgement{}, ErrApproval
	}
	// Persistence must separately enforce a single decision, current source,
	// target, allowed delivery state, fingerprint and authenticated authority in
	// one transaction. Repeating this calculation alone never releases a job.
	return ManualAlbumAcknowledgement{Fingerprint: fingerprint, Approver: name, AcknowledgedAt: now.UTC().Truncate(time.Millisecond)}, nil
}

// RestoreManualAlbumReview reconstitutes only the original immutable local
// candidate. Use the persisted preparation timestamp rather than today's time
// so the initial late-window and fingerprint do not drift after a restart.
// Comparison of the complete canonical record rejects malformed/tampered
// persisted fields. This does not recheck database source/target or authority.
func RestoreManualAlbumReview(album ManualAlbum, record ManualAlbumReviewRecord, preparedAt time.Time) (ManualAlbumReview, error) {
	candidate, err := PrepareManualAlbumReview(album, ManualAlbumReviewInput{ID: record.ID, Project: record.Project, Caption: record.Caption, Audience: record.Audience, Target: record.Target, ScheduledAt: time.UnixMilli(record.ScheduledMS).UTC(), TimeZone: record.TimeZone, LocalTime: record.LocalTime}, preparedAt)
	if err != nil {
		return ManualAlbumReview{}, err
	}
	actual, err := json.Marshal(candidate.Record())
	if err != nil {
		return ManualAlbumReview{}, err
	}
	stored, err := json.Marshal(record)
	if err != nil || string(actual) != string(stored) {
		return ManualAlbumReview{}, ErrApproval
	}
	return candidate, nil
}
