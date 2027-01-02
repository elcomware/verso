package publishingdb

import (
	"context"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

// No public route invokes this internal transaction until the host enforces
// scoped project/jobs/review permissions and authoritative plan allowance.
type manualAlbumBinding struct {
	Review          core.ManualAlbumReviewRecord    `json:"review"`
	Acknowledgement core.ManualAlbumAcknowledgement `json:"acknowledgement"`
}

func (s Repository) AdmitManualAlbumCandidate(ctx context.Context, id, fingerprint string, limit int, now time.Time) error {
	if limit <= 0 {
		return core.ErrAccess
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	candidate, ack, err := readManualAlbumReviewCandidate(ctx, tx, id)
	if err != nil {
		return err
	}
	r := candidate.Record()
	if ack == nil || r.Fingerprint != fingerprint || ack.Fingerprint != fingerprint || ack.AcknowledgedAt.After(now) {
		return core.ErrApproval
	}
	if err = admitManualAlbumTx(ctx, tx, r, *ack, limit, now); err != nil {
		return err
	}
	return tx.Commit()
}

// Host admission atomically stores a fresh named decision and queue binding.
// A separately staged/acknowledged closed candidate cannot bypass this review.
func (s Repository) ReviewAndAdmitManualAlbum(ctx context.Context, id, fingerprint, name string, reviewed bool, limit int, now time.Time) error {
	if limit <= 0 {
		return core.ErrAccess
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	candidate, prior, err := readManualAlbumReviewCandidate(ctx, tx, id)
	if err != nil {
		return err
	}
	if prior != nil {
		return core.ErrConflict
	}
	ack, err := candidate.Acknowledge(fingerprint, name, reviewed, now)
	if err != nil {
		return err
	}
	raw, err := json.Marshal(ack)
	if err != nil {
		return err
	}
	if err = changed(tx.ExecContext(ctx, `UPDATE manual_album_review_candidates SET acknowledgement=? WHERE id=? AND fingerprint=? AND acknowledgement IS NULL`, raw, id, fingerprint)); err != nil {
		return err
	}
	if err = admitManualAlbumTx(ctx, tx, candidate.Record(), ack, limit, now); err != nil {
		return err
	}
	return tx.Commit()
}

func admitManualAlbumTx(ctx context.Context, tx *sql.Tx, r core.ManualAlbumReviewRecord, ack core.ManualAlbumAcknowledgement, limit int, now time.Time) error {
	at := time.UnixMilli(r.ScheduledMS).UTC()
	if at.Before(now.Add(-core.LateLimit)) {
		return core.ErrTime
	}
	content, err := hex.DecodeString(r.CreativeProof)
	if err != nil || len(content) != 32 {
		return core.ErrApproval
	}
	var revision [32]byte
	copy(revision[:], content)
	v := core.Snapshot{ID: r.ID, Channel: r.Target.Channel, Project: r.Project, Caption: r.Caption, ProfileID: r.Target.ID,
		ScheduledAt: at, TimeZone: r.TimeZone, LocalTime: r.LocalTime, QueueLimit: limit, Target: &r.Target}
	// Shared quota, pending-content and duplicate checks, no legacy single-page
	// approval and no image; immutable album binding is set in this transaction.
	if err = scheduleOccurrence(ctx, tx, v, now, revision); err != nil {
		return err
	}
	raw, err := json.Marshal(manualAlbumBinding{Review: r, Acknowledgement: ack})
	if err != nil {
		return err
	}
	if err = changed(tx.ExecContext(ctx, `UPDATE deliveries SET manual_album=? WHERE id=? AND manual_album IS NULL AND auto=0 AND image='' AND receipt=''`, string(raw), r.ID)); err != nil {
		return err
	}
	return nil
}

// Rehydrate the exact candidate and immutable reviewed artwork in the same
// transaction. Do not expose a staged candidate, held or future delivery.
func readManualAlbumHandoff(ctx context.Context, tx *sql.Tx, id, fingerprint string, now time.Time) (core.ManualAlbum, core.ManualAlbumReviewRecord, sql.NullInt64, error) {
	var raw string
	var prepared sql.NullInt64
	var pending bool
	var scheduled int64
	var caption, project, profile, channel, status string
	err := tx.QueryRowContext(ctx, `SELECT manual_album,manual_album_archive_prepared,scheduled,caption,project,COALESCE(profile_id,''),channel,status,`+pendingTwin+`
 FROM deliveries WHERE id=? AND manual_album IS NOT NULL AND auto=0 AND image='' AND receipt=''`, id).Scan(&raw, &prepared, &scheduled, &caption, &project, &profile, &channel, &status, &pending)
	if errors.Is(err, sql.ErrNoRows) {
		err = core.ErrMissing
	}
	if err != nil {
		return core.ManualAlbum{}, core.ManualAlbumReviewRecord{}, prepared, err
	}
	if pending {
		return core.ManualAlbum{}, core.ManualAlbumReviewRecord{}, prepared, core.ErrPending
	}
	if status != core.Manual || scheduled > now.UnixMilli() {
		return core.ManualAlbum{}, core.ManualAlbumReviewRecord{}, prepared, core.ErrConflict
	}
	candidate, ack, err := readManualAlbumReviewCandidate(ctx, tx, id)
	if err != nil {
		return core.ManualAlbum{}, core.ManualAlbumReviewRecord{}, prepared, err
	}
	r := candidate.Record()
	if ack == nil || fingerprint != r.Fingerprint || ack.Fingerprint != fingerprint || r.ScheduledMS != scheduled || r.Caption != caption || r.Project != project || r.Target.ID != profile || r.Target.Channel != channel {
		return core.ManualAlbum{}, core.ManualAlbumReviewRecord{}, prepared, core.ErrApproval
	}
	canonical, err := json.Marshal(manualAlbumBinding{Review: r, Acknowledgement: *ack})
	if err != nil || string(canonical) != raw {
		return core.ManualAlbum{}, core.ManualAlbumReviewRecord{}, prepared, core.ErrApproval
	}
	album, err := readFrozenManualAlbumArtifact(ctx, tx, r.ArtifactProof)
	return album, r, prepared, err
}

func (s Repository) ReadManualAlbumHandoff(ctx context.Context, id, fingerprint string, now time.Time) (core.ManualAlbum, core.ManualAlbumReviewRecord, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return core.ManualAlbum{}, core.ManualAlbumReviewRecord{}, err
	}
	defer tx.Rollback()
	album, review, _, err := readManualAlbumHandoff(ctx, tx, id, fingerprint, now)
	if err != nil {
		return core.ManualAlbum{}, core.ManualAlbumReviewRecord{}, err
	}
	if err = tx.Commit(); err != nil {
		return core.ManualAlbum{}, core.ManualAlbumReviewRecord{}, err
	}
	return album, review, nil
}

// Records only that the application prepared the verified archive. It does
// not claim the recipient saved it, that a platform received it, or delivery.
func (s Repository) MarkManualAlbumArchivePrepared(ctx context.Context, id, fingerprint string, now time.Time) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, _, _, err = readManualAlbumHandoff(ctx, tx, id, fingerprint, now); err != nil {
		return err
	}
	if err = changed(tx.ExecContext(ctx, `UPDATE deliveries SET manual_album_archive_prepared=COALESCE(manual_album_archive_prepared,?) WHERE id=? AND status='manual' AND manual_album IS NOT NULL`, now.UnixMilli(), id)); err != nil {
		return err
	}
	return tx.Commit()
}

func (s Repository) ConfirmManualAlbum(ctx context.Context, id, fingerprint string, now time.Time, rawLink string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	_, r, prepared, err := readManualAlbumHandoff(ctx, tx, id, fingerprint, now)
	if err != nil {
		return err
	}
	if !prepared.Valid || prepared.Int64 > now.UnixMilli() {
		return core.ErrApproval
	}
	link, err := core.ManualPostLink(r.Target.Channel, rawLink)
	if err != nil {
		return err
	}
	if err = changed(tx.ExecContext(ctx, `UPDATE deliveries SET status='confirmed',updated=?,manual_post_link=? WHERE id=? AND status='manual' AND auto=0 AND receipt='' AND manual_album IS NOT NULL`, now.UnixMilli(), link, id)); err != nil {
		return err
	}
	return tx.Commit()
}
