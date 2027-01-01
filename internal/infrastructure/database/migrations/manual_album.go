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
