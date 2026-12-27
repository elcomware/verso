package publishing

import (
	"context"
	"database/sql"
	"encoding/base64"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

// Keep the source pages in the same transaction as their delivery and review.
// The fixture is the only caller providing an ordered set. Normal workspaces
// need no new tables, provider settings or extra media.
func saveLinkedinFrames(ctx context.Context, tx *sql.Tx, s core.Snapshot) error {
	frames, _, err := freezeLinkedinFrames(s.Images)
	if err != nil {
		return err
	}
	cover := frames[0]
	if cover.Alt != s.Alt || s.Image != "data:"+cover.Kind+";base64,"+base64.StdEncoding.EncodeToString(cover.Data) ||
		s.ImageSetProof != linkedinSetProof(linkedinClaim(s), s.Caption, s.Alt, frames) {
		return core.ErrApproval
	}
	if _, err = tx.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS linkedin_trial_images(
  delivery TEXT NOT NULL, slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 19),
  kind TEXT NOT NULL, alt TEXT NOT NULL, image BLOB NOT NULL,
  PRIMARY KEY(delivery,slot))`); err != nil {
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
func (s store) linkedinFrames(ctx context.Context, id, proof string) ([]linkedinFrame, []int, error) {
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
	var frames []linkedinFrame
	for rows.Next() {
		var i int
		var f linkedinFrame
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
	return freezeLinkedinFrames(frames)
}
