package publishingdb

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
)

// StageManualAlbumReviewCandidate atomically stores an immutable, closed
// review candidate and sealed ordered artifact. It creates no deliveries,
// reserves no public queue capacity, and establishes no user authority. Only
// an authenticated future host admission path may invoke it for real jobs.
func (s Repository) StageManualAlbumReviewCandidate(ctx context.Context, projectID string, revision int64, inputs []core.ManualAlbumInput, request core.ManualAlbumReviewInput, now time.Time) (core.ManualAlbumReviewRecord, error) {
	if len(inputs) < 2 || len(inputs) > core.ManualAlbumMaxFrames {
		return core.ManualAlbumReviewRecord{}, core.ErrMedia
	}
	source := core.ManualAlbumSource{ProjectID: projectID, Revision: revision}
	for _, v := range inputs {
		source.PageIDs = append(source.PageIDs, v.PageID)
	}
	album, err := core.FreezeManualAlbum(source, inputs)
	if err != nil {
		return core.ManualAlbumReviewRecord{}, err
	}
	now = now.UTC().Truncate(time.Millisecond)
	candidate, err := core.PrepareManualAlbumReview(album, request, now)
	if err != nil {
		return core.ManualAlbumReviewRecord{}, err
	}
	record := candidate.Record()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return core.ManualAlbumReviewRecord{}, err
	}
	defer tx.Rollback()
	if err = verifyManualAlbumCandidateSourceTarget(ctx, tx, record); err != nil {
		return core.ManualAlbumReviewRecord{}, err
	}
	// The ID is not a reserved queue ID. Refuse any existing legacy delivery
	// collision now; a future real admission must recheck at its own insert.
	var exists bool
	if err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM deliveries WHERE id=?)`, record.ID).Scan(&exists); err != nil {
		return core.ManualAlbumReviewRecord{}, err
	}
	if exists {
		return core.ManualAlbumReviewRecord{}, core.ErrConflict
	}
	if _, err = stageFrozenManualAlbum(ctx, tx, album); err != nil {
		if !errors.Is(err, core.ErrConflict) {
			return core.ManualAlbumReviewRecord{}, err
		}
		// A prior independent stage can supply the same content-addressed artifact
		// only after its sealed manifest and every stored frame verify completely.
		existing, readErr := readFrozenManualAlbumArtifact(ctx, tx, record.ArtifactProof)
		if readErr != nil {
			return core.ManualAlbumReviewRecord{}, readErr
		}
		if existing.Manifest().Proof != album.Manifest().Proof {
			return core.ManualAlbumReviewRecord{}, core.ErrMedia
		}
	}
	if err = migrations.SQLiteManualAlbumReviewCandidates(ctx, tx); err != nil {
		return core.ManualAlbumReviewRecord{}, err
	}
	raw, err := json.Marshal(record)
	if err != nil {
		return core.ManualAlbumReviewRecord{}, err
	}
	err = changed(tx.ExecContext(ctx, `INSERT INTO manual_album_review_candidates(id,artifact_proof,fingerprint,creative_proof,target_id,scheduled_ms,prepared_ms,body)
 VALUES(?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`, record.ID, record.ArtifactProof, record.Fingerprint, record.CreativeProof, record.Target.ID, record.ScheduledMS, now.UnixMilli(), raw))
	if err != nil {
		return core.ManualAlbumReviewRecord{}, err
	}
	if err = tx.Commit(); err != nil {
		return core.ManualAlbumReviewRecord{}, err
	}
	return record, nil
}

// Verify the full, current saved source and manual target in the same
// transaction. The named target is a routing label, not provider consent.
func verifyManualAlbumCandidateSourceTarget(ctx context.Context, tx *sql.Tx, r core.ManualAlbumReviewRecord) error {
	if err := verifyManualAlbumSource(ctx, tx, r.Source); err != nil {
		return err
	}
	var name string
	err := tx.QueryRowContext(ctx, `SELECT name FROM projects WHERE id=? AND revision=?`, r.Source.ProjectID, r.Source.Revision).Scan(&name)
	if errors.Is(err, sql.ErrNoRows) {
		return core.ErrApproval
	}
	if err != nil {
		return err
	}
	if name != r.Project {
		return core.ErrApproval
	}
	var current core.Target
	err = tx.QueryRowContext(ctx, `SELECT id,channel,name,handle,kind FROM social_profiles WHERE id=? AND channel=? AND removed IS NULL`, r.Target.ID, r.Target.Channel).Scan(&current.ID, &current.Channel, &current.Name, &current.Handle, &current.Kind)
	if errors.Is(err, sql.ErrNoRows) {
		return core.ErrTarget
	}
	if err != nil {
		return err
	}
	if current != r.Target {
		return core.ErrTarget
	}
	return nil
}

// ReadManualAlbumReviewCandidate returns internal integrity metadata only,
// not image bytes, a downloadable handoff, or a public delivery/approval.
func (s Repository) ReadManualAlbumReviewCandidate(ctx context.Context, id string) (core.ManualAlbumReviewRecord, *core.ManualAlbumAcknowledgement, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return core.ManualAlbumReviewRecord{}, nil, err
	}
	defer tx.Rollback()
	candidate, ack, err := readManualAlbumReviewCandidate(ctx, tx, id)
	if err != nil {
		return core.ManualAlbumReviewRecord{}, nil, err
	}
	if err = tx.Commit(); err != nil {
		return core.ManualAlbumReviewRecord{}, nil, err
	}
	return candidate.Record(), ack, nil
}

func readManualAlbumReviewCandidate(ctx context.Context, tx *sql.Tx, id string) (core.ManualAlbumReview, *core.ManualAlbumAcknowledgement, error) {
	var exists bool
	if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='manual_album_review_candidates')`).Scan(&exists); err != nil {
		return core.ManualAlbumReview{}, nil, err
	}
	if !exists {
		return core.ManualAlbumReview{}, nil, core.ErrMissing
	}
	var raw, ackRaw []byte
	var artifact, fingerprint, creative, target string
	var scheduled, prepared int64
	err := tx.QueryRowContext(ctx, `SELECT artifact_proof,fingerprint,creative_proof,target_id,scheduled_ms,prepared_ms,body,acknowledgement FROM manual_album_review_candidates WHERE id=?`, id).Scan(&artifact, &fingerprint, &creative, &target, &scheduled, &prepared, &raw, &ackRaw)
	if errors.Is(err, sql.ErrNoRows) {
		return core.ManualAlbumReview{}, nil, core.ErrMissing
	}
	if err != nil {
		return core.ManualAlbumReview{}, nil, err
	}
	var record core.ManualAlbumReviewRecord
	if len(raw) > 131072 || prepared <= 0 || json.Unmarshal(raw, &record) != nil || record.ID != id || record.ArtifactProof != artifact || record.Fingerprint != fingerprint || record.CreativeProof != creative || record.Target.ID != target || record.ScheduledMS != scheduled {
		return core.ManualAlbumReview{}, nil, core.ErrApproval
	}
	if err = verifyManualAlbumCandidateSourceTarget(ctx, tx, record); err != nil {
		return core.ManualAlbumReview{}, nil, err
	}
	album, err := readFrozenManualAlbumArtifact(ctx, tx, artifact)
	if err != nil {
		return core.ManualAlbumReview{}, nil, err
	}
	candidate, err := core.RestoreManualAlbumReview(album, record, time.UnixMilli(prepared).UTC())
	if err != nil {
		return core.ManualAlbumReview{}, nil, err
	}
	canonical, err := json.Marshal(candidate.Record())
	if err != nil || string(canonical) != string(raw) {
		return core.ManualAlbumReview{}, nil, core.ErrApproval
	}
	if len(ackRaw) == 0 {
		return candidate, nil, nil
	}
	var ack core.ManualAlbumAcknowledgement
	if len(ackRaw) > 2048 || json.Unmarshal(ackRaw, &ack) != nil {
		return core.ManualAlbumReview{}, nil, core.ErrApproval
	}
	checked, err := candidate.Acknowledge(ack.Fingerprint, ack.Approver, true, ack.AcknowledgedAt)
	if err != nil {
		return core.ManualAlbumReview{}, nil, err
	}
	canonical, err = json.Marshal(checked)
	if err != nil || string(canonical) != string(ackRaw) {
		return core.ManualAlbumReview{}, nil, core.ErrApproval
	}
	return candidate, &checked, nil
}

// RecordManualAlbumReviewAcknowledgement stores a single explicit typed-name
// acknowledgement against the current exact candidate. This is closed local
// evidence, NOT approval authority, a release or confirmation of a post. An
// eventual public host route must separately authenticate and authorize its
// caller and atomically link the real delivery with the named decision.
func (s Repository) RecordManualAlbumReviewAcknowledgement(ctx context.Context, id, fingerprint, name string, reviewed bool, now time.Time) (core.ManualAlbumAcknowledgement, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return core.ManualAlbumAcknowledgement{}, err
	}
	defer tx.Rollback()
	candidate, prior, err := readManualAlbumReviewCandidate(ctx, tx, id)
	if err != nil {
		return core.ManualAlbumAcknowledgement{}, err
	}
	if prior != nil {
		return core.ManualAlbumAcknowledgement{}, core.ErrConflict
	}
	ack, err := candidate.Acknowledge(fingerprint, name, reviewed, now)
	if err != nil {
		return core.ManualAlbumAcknowledgement{}, err
	}
	raw, err := json.Marshal(ack)
	if err != nil {
		return core.ManualAlbumAcknowledgement{}, err
	}
	if err = changed(tx.ExecContext(ctx, `UPDATE manual_album_review_candidates SET acknowledgement=? WHERE id=? AND fingerprint=? AND acknowledgement IS NULL`, raw, id, fingerprint)); err != nil {
		return core.ManualAlbumAcknowledgement{}, err
	}
	if err = tx.Commit(); err != nil {
		return core.ManualAlbumAcknowledgement{}, err
	}
	return ack, nil
}
