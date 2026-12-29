package hosted

import (
	"context"
	"database/sql"
	"encoding/json"

	"github.com/elcomware/verso/internal/ports/projectsync"
)

type recording struct {
	projectsync.Metadata
	complete bool
}

// The rows and publication marker must be read in the same transaction as
// the project revision. A partial upload never becomes a playable track.
func audioInventory(ctx context.Context, tx *sql.Tx, owner, id string) (map[string]recording, projectsync.MixManifest, error) {
	var marker string
	err := tx.QueryRowContext(ctx, "SELECT version FROM source_mixes WHERE account=? AND project=?", owner, id).Scan(&marker)
	if err != nil && err != sql.ErrNoRows {
		return nil, projectsync.MixManifest{}, projectsync.ErrTransfer
	}
	rows, err := tx.QueryContext(ctx, `SELECT p.slot,p.metadata,
 (SELECT count(*) FROM source_pieces q WHERE q.account=p.account AND q.project=p.project AND q.slot=p.slot)
 FROM source_pieces p WHERE p.account=? AND p.project=? AND p.part=0 AND p.slot NOT LIKE 'video-%'`, owner, id)
	if err != nil {
		return nil, projectsync.MixManifest{}, projectsync.ErrTransfer
	}
	defer rows.Close()
	inventory := map[string]recording{}
	var tracks []projectsync.MixTrack
	for rows.Next() {
		var slot, raw string
		var count int
		if rows.Scan(&slot, &raw, &count) != nil {
			return nil, projectsync.MixManifest{}, projectsync.ErrTransfer
		}
		if !projectsync.AudioSlot(slot) && !projectsync.PendingSlot(slot) {
			continue
		}
		var meta projectsync.Metadata
		if json.Unmarshal([]byte(raw), &meta) != nil || !meta.Valid(slot) || count > meta.Count() {
			return nil, projectsync.MixManifest{}, projectsync.ErrTransfer
		}
		inventory[slot] = recording{meta, count == meta.Count()}
		if projectsync.AudioSlot(slot) && count == meta.Count() {
			tracks = append(tracks, projectsync.MixTrack{Slot: slot, Metadata: meta})
		}
	}
	if rows.Err() != nil {
		return nil, projectsync.MixManifest{}, projectsync.ErrTransfer
	}
	m := projectsync.NewMix(tracks, true)
	// Legacy single-file uploads are discoverable for manual restore but
	// never silently opt a device into automatic whole-mix downloads.
	if m.Version != marker {
		m = projectsync.NewMix(tracks, false)
	}
	return inventory, m, nil
}

func (r recording) matches(m projectsync.Metadata) bool {
	return r.complete && r.Hash == m.Hash && r.MIME == m.MIME && r.Size == m.Size
}

// publishMix changes only references and metadata. The underlying blocks
// were verified during upload. Keep all active rows until every replacement
// is ready, then publish the complete set in one transaction.
func publishMix(ctx context.Context, tx *sql.Tx, owner, id string, in *projectsync.Piece) (projectsync.Piece, error) {
	files, current, err := audioInventory(ctx, tx, owner, id)
	if err != nil {
		return projectsync.Piece{}, err
	}
	if in == nil {
		return projectsync.Piece{Manifest: &current}, nil
	}
	if !in.Manifest.Valid(true) {
		return projectsync.Piece{}, projectsync.ErrInvalidPiece
	}
	desired := projectsync.NewMix(in.Manifest.Tracks, true)
	if current.Version == desired.Version {
		// A retry after a lost acknowledgement changes nothing.
		return projectsync.Piece{Manifest: &current}, nil
	}
	if current.Version != in.Manifest.Version {
		return projectsync.Piece{}, projectsync.ErrChanged
	}

	keep := map[string]bool{}
	for _, t := range desired.Tracks {
		active := files[t.Slot]
		if active.matches(t.Metadata) {
			keep[t.Slot] = true
			continue
		}
		// A partially uploaded legacy file may still be resuming.
		if (active.Size != 0 && !active.complete) || !files["pending-"+t.Slot].matches(t.Metadata) {
			return projectsync.Piece{}, projectsync.ErrChanged
		}
	}
	for _, t := range current.Tracks {
		if !keep[t.Slot] {
			if _, err := tx.ExecContext(ctx, "DELETE FROM source_pieces WHERE account=? AND project=? AND slot=?", owner, id, t.Slot); err != nil {
				return projectsync.Piece{}, projectsync.ErrTransfer
			}
		}
	}
	for _, t := range desired.Tracks {
		source := "pending-" + t.Slot
		if keep[t.Slot] {
			if files[t.Slot].Metadata == t.Metadata {
				continue
			}
			source = t.Slot
		}
		raw, err := json.Marshal(t.Metadata)
		if err != nil {
			return projectsync.Piece{}, projectsync.ErrInvalidPiece
		}
		res, err := tx.ExecContext(ctx, "UPDATE source_pieces SET slot=?,metadata=? WHERE account=? AND project=? AND slot=?", t.Slot, string(raw), owner, id, source)
		if err != nil {
			return projectsync.Piece{}, projectsync.ErrTransfer
		}
		if n, err := res.RowsAffected(); err != nil || n != int64(t.Count()) {
			return projectsync.Piece{}, projectsync.ErrTransfer
		}
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO source_mixes (account,project,version) VALUES(?,?,?)
	 ON CONFLICT(account,project) DO UPDATE SET version=excluded.version`, owner, id, desired.Version)
	if err != nil {
		return projectsync.Piece{}, projectsync.ErrTransfer
	}
	return projectsync.Piece{Manifest: &desired}, nil
}
