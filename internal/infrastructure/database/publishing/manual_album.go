package publishingdb

import (
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"slices"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
)

// StageManualAlbum stores rendered pages only, not a delivery. It is not part
// of the public queue Store interface or registered in any HTTP adapter.
// The subsequent admission transaction must revalidate the current source,
// enforce authorization, bind proof to a manual delivery and its approval,
// and reserve capacity before this artifact can ever be handed off.
func (s Repository) StageManualAlbum(ctx context.Context, projectID string, revision int64, inputs []core.ManualAlbumInput) (core.ManualAlbumManifest, error) {
	if len(inputs) < 2 || len(inputs) > core.ManualAlbumMaxFrames {
		return core.ManualAlbumManifest{}, core.ErrMedia
	}
	source := core.ManualAlbumSource{ProjectID: projectID, Revision: revision}
	for _, input := range inputs {
		source.PageIDs = append(source.PageIDs, input.PageID)
	}
	// Decode outside the database transaction, then verify authoritative
	// source order/revision inside the same transaction that seals the bytes.
	album, err := core.FreezeManualAlbum(source, inputs)
	if err != nil {
		return core.ManualAlbumManifest{}, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return core.ManualAlbumManifest{}, err
	}
	defer tx.Rollback()
	manifest, err := stageFrozenManualAlbum(ctx, tx, album)
	if err != nil {
		return core.ManualAlbumManifest{}, err
	}
	if err = tx.Commit(); err != nil {
		return core.ManualAlbumManifest{}, err
	}
	return manifest, nil
}

// stageFrozenManualAlbum never commits the caller's transaction. A future
// internal queue admission must use this same transaction to bind the sealed
// artifact to the approved delivery, source revision and capacity reservation.
// No such admission or external route exists yet.
func stageFrozenManualAlbum(ctx context.Context, tx *sql.Tx, album core.ManualAlbum) (core.ManualAlbumManifest, error) {
	manifest := album.Manifest()
	if err := verifyManualAlbumSource(ctx, tx, manifest.Source); err != nil {
		return core.ManualAlbumManifest{}, err
	}
	if err := migrations.SQLiteManualAlbumArtifacts(ctx, tx); err != nil {
		return core.ManualAlbumManifest{}, err
	}
	raw, err := json.Marshal(manifest)
	if err != nil {
		return core.ManualAlbumManifest{}, err
	}
	err = changed(tx.ExecContext(ctx, `INSERT INTO manual_album_artifacts(proof,project_id,revision,manifest)
 VALUES(?,?,?,?) ON CONFLICT DO NOTHING`, manifest.Proof, manifest.Source.ProjectID, manifest.Source.Revision, raw))
	if err != nil {
		return core.ManualAlbumManifest{}, err
	}
	for slot, frame := range manifest.Frames {
		data, ok := album.Frame(slot)
		if !ok {
			return core.ManualAlbumManifest{}, core.ErrMedia
		}
		if _, err = tx.ExecContext(ctx, `INSERT INTO manual_album_artifact_frames(proof,slot,page_id,kind,alt,image)
 VALUES(?,?,?,?,?,?)`, manifest.Proof, slot, frame.PageID, frame.Kind, frame.Alt, data); err != nil {
			return core.ManualAlbumManifest{}, err
		}
	}
	if err = changed(tx.ExecContext(ctx, `UPDATE manual_album_artifacts SET sealed=1 WHERE proof=? AND sealed=0`, manifest.Proof)); err != nil {
		return core.ManualAlbumManifest{}, err
	}
	return manifest, nil
}

func verifyManualAlbumSource(ctx context.Context, tx *sql.Tx, source core.ManualAlbumSource) error {
	var document []byte
	if err := tx.QueryRowContext(ctx, `SELECT document FROM projects WHERE id=? AND revision=?`, source.ProjectID, source.Revision).Scan(&document); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return core.ErrApproval
		}
		return err
	}
	var saved struct {
		ContentType string `json:"contentType"`
		Pages       []struct {
			ID string `json:"id"`
		} `json:"pages"`
	}
	if json.Unmarshal(document, &saved) != nil || saved.ContentType != "carousel" || len(saved.Pages) != len(source.PageIDs) {
		return core.ErrApproval
	}
	ids := make([]string, len(saved.Pages))
	for i, p := range saved.Pages {
		ids[i] = p.ID
	}
	if !slices.Equal(ids, source.PageIDs) {
		return core.ErrApproval
	}
	return nil
}

// ReadManualAlbumArtifact is an internal integrity read, never proof of
// permission to download or publish. Revalidate all stored frames and their
// server-created manifest on every read. Do not conflate it with Media().
func (s Repository) ReadManualAlbumArtifact(ctx context.Context, proof string) (core.ManualAlbum, error) {
	if !core.ValidManualAlbumProof(proof) {
		return core.ManualAlbum{}, core.ErrMedia
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return core.ManualAlbum{}, err
	}
	defer tx.Rollback()
	album, err := readFrozenManualAlbumArtifact(ctx, tx, proof)
	if err != nil {
		return core.ManualAlbum{}, err
	}
	if err = tx.Commit(); err != nil {
		return core.ManualAlbum{}, err
	}
	return album, nil
}

// readFrozenManualAlbumArtifact deliberately uses the caller's transaction,
// allowing the candidate's source, target, sealed artifact and decision to
// be verified against the same database snapshot.
func readFrozenManualAlbumArtifact(ctx context.Context, tx *sql.Tx, proof string) (core.ManualAlbum, error) {
	if !core.ValidManualAlbumProof(proof) {
		return core.ManualAlbum{}, core.ErrMedia
	}
	var exists bool
	if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='manual_album_artifacts')`).Scan(&exists); err != nil {
		return core.ManualAlbum{}, err
	}
	if !exists {
		return core.ManualAlbum{}, core.ErrMissing
	}
	var raw []byte
	var projectID string
	var revision int64
	err := tx.QueryRowContext(ctx, `SELECT manifest,project_id,revision FROM manual_album_artifacts WHERE proof=? AND sealed=1`, proof).Scan(&raw, &projectID, &revision)
	if errors.Is(err, sql.ErrNoRows) {
		return core.ManualAlbum{}, core.ErrMissing
	}
	if err != nil {
		return core.ManualAlbum{}, err
	}
	var manifest core.ManualAlbumManifest
	if json.Unmarshal(raw, &manifest) != nil || manifest.Proof != proof || manifest.Source.ProjectID != projectID || manifest.Source.Revision != revision {
		return core.ManualAlbum{}, core.ErrMedia
	}
	rows, err := tx.QueryContext(ctx, `SELECT slot,page_id,kind,alt,image FROM manual_album_artifact_frames WHERE proof=? ORDER BY slot`, proof)
	if err != nil {
		return core.ManualAlbum{}, err
	}
	var inputs []core.ManualAlbumInput
	total := 0
	for rows.Next() {
		var slot int
		var pageID, kind, alt string
		var data []byte
		if err = rows.Scan(&slot, &pageID, &kind, &alt, &data); err != nil {
			rows.Close()
			return core.ManualAlbum{}, err
		}
		total += len(data)
		if slot != len(inputs) || len(inputs) >= core.ManualAlbumMaxFrames || total > core.ManualAlbumMaxBytes || len(data) > core.MaxImage {
			rows.Close()
			return core.ManualAlbum{}, core.ErrMedia
		}
		inputs = append(inputs, core.ManualAlbumInput{PageID: pageID, Alt: alt, Image: "data:" + kind + ";base64," + base64.StdEncoding.EncodeToString(data)})
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return core.ManualAlbum{}, err
	}
	album, err := core.FreezeManualAlbum(manifest.Source, inputs)
	if err != nil {
		return core.ManualAlbum{}, err
	}
	canonical, err := json.Marshal(album.Manifest())
	if err != nil || string(canonical) != string(raw) || album.Manifest().Proof != proof {
		return core.ManualAlbum{}, core.ErrMedia
	}
	return album, nil
}
