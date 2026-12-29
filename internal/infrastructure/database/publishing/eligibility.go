package publishingdb

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

// A claim is for this exact approved creative and consent. In particular an
// old backup containing an attempt must never become a blind replay.
func (s Repository) CheckClaim(ctx context.Context, v core.Snapshot, now time.Time) error {
	content, err := json.Marshal([3]string{v.Caption, v.Alt, v.Image})
	if err != nil {
		return err
	}
	revision := sha256.Sum256(content)
	var valid, replay bool
	err = s.db.QueryRowContext(ctx, `SELECT
        status='sending' AND auto=1 AND account=? AND channel=? AND scheduled=?
        AND consent_at IS NOT NULL AND consent_at<=? AND replaced_by IS NULL AND revision=? AND COALESCE(subject,'')=?
        AND ((audience IS NULL AND ?=0) OR (audience='public' AND ?=1 AND EXISTS (
            SELECT 1 FROM delivery_approvals a WHERE a.delivery=deliveries.id
            AND a.approved_at IS NOT NULL AND a.invalidated IS NULL
            AND COALESCE(json_extract(a.body,'$.imageSetProof'),'')=?)))
        AND NOT EXISTS (SELECT 1 FROM delivery_limits l WHERE l.channel=deliveries.channel AND l.account=deliveries.account AND l.until_ms>?),
        EXISTS(SELECT 1 FROM delivery_attempts a WHERE a.id=deliveries.id)
        OR EXISTS(SELECT 1 FROM deliveries AS pending WHERE pending.id<>deliveries.id
            AND pending.status IN ('sending','unknown') AND `+sameCreative+`)
        FROM deliveries WHERE id=?`, v.Account, v.Channel, v.ScheduledAt.UnixMilli(), now.UnixMilli(), revision[:], v.Subject, v.Review != nil, v.Approved, v.ImageSetProof, now.UnixMilli(), v.ID).Scan(&valid, &replay)
	if err != nil {
		return err
	}
	if replay {
		return core.ErrPending
	}
	if !valid {
		return core.ErrReview
	}
	return nil
}

// A manual fallback requires a refusal before any write. Named approvals
// include their delivery mode and need a fresh decision to change it.
const manualCandidate = `auto=1 AND status='failed' AND replaced_by IS NULL AND audience IS NULL
    AND blocked_by IN ('grant','plan','media') AND receipt=''
    AND NOT EXISTS(SELECT 1 FROM delivery_attempts a WHERE a.id=deliveries.id)`

func (s Repository) ForHandoff(ctx context.Context, id string, now time.Time) (core.Snapshot, error) {
	var v core.Snapshot
	var digest []byte
	err := s.db.QueryRowContext(ctx, `SELECT channel,project,caption,alt,image,COALESCE(time_zone,'UTC'),revision FROM deliveries
        WHERE id=? AND `+manualCandidate+`
        AND NOT EXISTS (SELECT 1 FROM delivery_limits l WHERE l.channel=deliveries.channel AND l.account=deliveries.account AND l.until_ms>?)`, id, now.UnixMilli()).Scan(
		&v.Channel, &v.Project, &v.Caption, &v.Alt, &v.Image, &v.TimeZone, &digest)
	if errors.Is(err, sql.ErrNoRows) {
		return v, core.ErrConflict
	}
	if err != nil {
		return v, err
	}
	data, err := json.Marshal([3]string{v.Caption, v.Alt, v.Image})
	sum := sha256.Sum256(data)
	if err != nil || !bytes.Equal(sum[:], digest) {
		return v, core.ErrConflict
	}
	return v, nil
}
