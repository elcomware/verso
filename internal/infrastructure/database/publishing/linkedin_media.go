package publishingdb

import (
	"context"
	"database/sql"
	"encoding/base64"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
)

// Keep the source pages in the same transaction as their delivery and review.
// The fixture is the only caller providing an ordered set. Normal workspaces
// need no new tables, provider settings or extra media.
func saveLinkedinFrames(ctx context.Context, tx *sql.Tx, s core.Snapshot) error {
	frames, _, err := core.FreezeLinkedInFrames(s.Images)
	if err != nil {
		return err
	}
	cover := frames[0]
	if cover.Alt != s.Alt || s.Image != "data:"+cover.Kind+";base64,"+base64.StdEncoding.EncodeToString(cover.Data) ||
		s.ImageSetProof != core.LinkedInSetProof(core.LinkedInClaim(s), s.Caption, s.Alt, frames) {
		return core.ErrApproval
	}
	if err = migrations.SQLiteLinkedInTrial(ctx, tx); err != nil {
		return err
	}
	for i, f := range frames {
		if _, err = tx.ExecContext(ctx, "INSERT INTO linkedin_trial_images(delivery,slot,kind,alt,image) VALUES(?,?,?,?,?)",
			s.ID, i, f.Kind, f.Alt, f.Data); err != nil {
			return err
		}
	}
	return nil
}

// A worker or a receipt lookup must retrieve the exact set authorised for
// this delivery. Revalidate the media and recompute the proof before use.
func (s Repository) LinkedInFrames(ctx context.Context, id, proof string) ([]core.ImageFrame, []int, error) {
	if s.db == nil || id == "" || proof == "" {
		return nil, nil, core.ErrApproval
	}
	rows, err := s.db.QueryContext(ctx, `SELECT f.slot,f.kind,f.alt,f.image FROM linkedin_trial_images f
  JOIN delivery_approvals a ON a.delivery=f.delivery WHERE f.delivery=?
  AND a.approved_at IS NOT NULL AND a.invalidated IS NULL AND json_extract(a.body,'$.imageSetProof')=?
  ORDER BY f.slot`, id, proof)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	var frames []core.ImageFrame
	for rows.Next() {
		var i int
		var f core.ImageFrame
		if err = rows.Scan(&i, &f.Kind, &f.Alt, &f.Data); err != nil {
			return nil, nil, err
		}
		if i != len(frames) {
			return nil, nil, core.ErrMedia
		}
		frames = append(frames, f)
	}
	if err = rows.Err(); err != nil {
		return nil, nil, err
	}
	return core.FreezeLinkedInFrames(frames)
}
