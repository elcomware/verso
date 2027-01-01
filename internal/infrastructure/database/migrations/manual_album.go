package migrations

import (
	"context"
	"database/sql"
)

// SQLiteManualAlbumArtifacts is the closed local staging store. No delivery,
// approval, queue worker or HTTP handler is enabled by this migration.
func SQLiteManualAlbumArtifacts(ctx context.Context, tx *sql.Tx) error {
	_, err := tx.ExecContext(ctx, `
CREATE TABLE IF NOT EXISTS manual_album_artifacts(
  proof TEXT PRIMARY KEY CHECK(length(proof)=64),
  project_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),
  manifest BLOB NOT NULL, sealed INTEGER NOT NULL DEFAULT 0 CHECK(sealed IN (0,1)));
CREATE TABLE IF NOT EXISTS manual_album_artifact_frames(
  proof TEXT NOT NULL REFERENCES manual_album_artifacts(proof) ON DELETE CASCADE,
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 4),
  page_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('image/jpeg','image/png')),
  alt TEXT NOT NULL, image BLOB NOT NULL CHECK(length(image) BETWEEN 1 AND 8388608),
  PRIMARY KEY(proof,slot), UNIQUE(proof,page_id));
CREATE TRIGGER IF NOT EXISTS immutable_manual_album_artifact BEFORE UPDATE OF proof,project_id,revision,manifest ON manual_album_artifacts
  BEGIN SELECT RAISE(ABORT,'Immutable manual album artifact'); END;
CREATE TRIGGER IF NOT EXISTS seal_manual_album_artifact BEFORE UPDATE OF sealed ON manual_album_artifacts
  WHEN OLD.sealed<>0 OR NEW.sealed<>1
  BEGIN SELECT RAISE(ABORT,'Immutable manual album seal'); END;
CREATE TRIGGER IF NOT EXISTS immutable_manual_album_frame BEFORE UPDATE ON manual_album_artifact_frames
  BEGIN SELECT RAISE(ABORT,'Immutable manual album frame'); END;
CREATE TRIGGER IF NOT EXISTS no_manual_album_append AFTER INSERT ON manual_album_artifact_frames
  WHEN NOT EXISTS(SELECT 1 FROM manual_album_artifacts WHERE proof=NEW.proof AND sealed=0)
  BEGIN SELECT RAISE(ABORT,'Manual album already sealed'); END;`)
	return err
}

// SQLiteManualAlbumReviewCandidates stores closed local review candidates.
// These records are explicitly not deliveries; the public queue, delivery
// approval endpoints and worker must never enumerate or release them.
func SQLiteManualAlbumReviewCandidates(ctx context.Context, tx *sql.Tx) error {
	_, err := tx.ExecContext(ctx, `
CREATE TABLE IF NOT EXISTS manual_album_review_candidates(
  id TEXT PRIMARY KEY,
  artifact_proof TEXT NOT NULL REFERENCES manual_album_artifacts(proof) ON DELETE RESTRICT,
  fingerprint TEXT NOT NULL UNIQUE CHECK(length(fingerprint)=64),
  creative_proof TEXT NOT NULL CHECK(length(creative_proof)=64),
  target_id TEXT NOT NULL,
  scheduled_ms INTEGER NOT NULL,
  prepared_ms INTEGER NOT NULL CHECK(prepared_ms>0),
  body BLOB NOT NULL CHECK(length(body) BETWEEN 1 AND 131072),
  acknowledgement BLOB CHECK(acknowledgement IS NULL OR length(acknowledgement) BETWEEN 1 AND 2048),
  UNIQUE(creative_proof,target_id,scheduled_ms));
CREATE TRIGGER IF NOT EXISTS manual_album_candidate_sealed BEFORE INSERT ON manual_album_review_candidates
  WHEN NOT EXISTS(SELECT 1 FROM manual_album_artifacts WHERE proof=NEW.artifact_proof AND sealed=1)
  BEGIN SELECT RAISE(ABORT,'Manual album artifact must be sealed'); END;
CREATE TRIGGER IF NOT EXISTS manual_album_candidate_starts_unacknowledged BEFORE INSERT ON manual_album_review_candidates
  WHEN NEW.acknowledgement IS NOT NULL
  BEGIN SELECT RAISE(ABORT,'Manual album candidate starts unacknowledged'); END;
CREATE TRIGGER IF NOT EXISTS immutable_manual_album_candidate BEFORE UPDATE OF id,artifact_proof,fingerprint,creative_proof,target_id,scheduled_ms,prepared_ms,body ON manual_album_review_candidates
  BEGIN SELECT RAISE(ABORT,'Immutable manual album candidate'); END;
CREATE TRIGGER IF NOT EXISTS immutable_manual_album_acknowledgement BEFORE UPDATE OF acknowledgement ON manual_album_review_candidates
  WHEN OLD.acknowledgement IS NOT NULL OR NEW.acknowledgement IS NULL
  BEGIN SELECT RAISE(ABORT,'Immutable manual album acknowledgement'); END;`)
	return err
}
