package publishingdb

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

// Fingerprint includes the exact canonical image, caption and alt (already
// digested by the queue) as well as the requested destination and source.
func approvalFor(v core.Snapshot, content [32]byte) (core.Approval, error) {
	mime, _, _ := strings.Cut(strings.TrimPrefix(v.Image, "data:"), ";")
	a := core.Approval{ImageSetProof: v.ImageSetProof, Target: v.Target, ApprovalSource: *v.Review, Channel: v.Channel, Account: v.Account, Auto: v.Auto, Output: mime}
	data, err := json.Marshal([]any{v.ID, v.Project, v.Subject, v.ScheduledAt.UnixMilli(), content, a, v.Styles})
	if err != nil {
		return a, err
	}
	digest := sha256.Sum256(data)
	a.Fingerprint = hex.EncodeToString(digest[:])
	return a, nil
}

func requestApproval(ctx context.Context, tx *sql.Tx, v core.Snapshot, content [32]byte) error {
	var found bool
	err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM projects p
 WHERE p.id=? AND p.revision=? AND p.name=?
 AND EXISTS(SELECT 1 FROM json_each(CAST(p.document AS TEXT),'$.pages')
 WHERE json_extract(value,'$.id')=?))`, v.Review.ProjectID, v.Review.Revision, v.Project, v.Review.PageID).Scan(&found)
	if err != nil {
		return err
	}
	if !found {
		return core.ErrApproval
	}
	if v.ImageSetProof != "" {
		if err = saveLinkedinFrames(ctx, tx, v); err != nil {
			return err
		}
	}
	a, err := approvalFor(v, content)
	if err != nil {
		return err
	}
	raw, err := json.Marshal(a)
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO delivery_approvals(delivery,project_id,body) VALUES(?,?,?)`, v.ID, v.Review.ProjectID, string(raw))
	return err
}

func readApproval(body string, approver sql.NullString, approved, invalidated sql.NullInt64) (*core.Approval, error) {
	var a core.Approval
	if err := json.Unmarshal([]byte(body), &a); err != nil {
		return nil, err
	}
	if approved.Valid {
		stamp := time.UnixMilli(approved.Int64).UTC()
		a.Approver = approver.String
		a.ApprovedAt = &stamp
	}
	if invalidated.Valid {
		stamp := time.UnixMilli(invalidated.Int64).UTC()
		a.InvalidatedAt = &stamp
	}
	return &a, nil
}

// Approval and release are one transaction. A stale tab, lost response,
// concurrent save or second decision must never release stale work.
func (s Repository) Decide(ctx context.Context, id, proof, approver string, now time.Time) (string, error) {
	ms := now.UnixMilli()
	if approver == "" {
		err := changed(s.db.ExecContext(ctx, `UPDATE deliveries SET status='held',updated=?,
  error='Local review withdrawn. Prepare a new version for approval.'
  WHERE id=? AND status IN ('awaiting','queued','manual') AND EXISTS(
  SELECT 1 FROM delivery_approvals a WHERE a.delivery=deliveries.id AND json_extract(a.body,'$.fingerprint')=? AND a.invalidated IS NULL)`, ms, id, proof))
		return core.Held, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	err = changed(tx.ExecContext(ctx, `UPDATE delivery_approvals SET approver=?,approved_at=?
 WHERE delivery=? AND json_extract(body,'$.fingerprint')=? AND approved_at IS NULL AND invalidated IS NULL`, approver, ms, id, proof))
	if err != nil {
		return "", err
	}
	var status string
	err = tx.QueryRowContext(ctx, `UPDATE deliveries SET status=CASE WHEN auto=0 AND scheduled<=? THEN 'manual' ELSE 'queued' END,updated=?
 WHERE id=? AND status='awaiting' AND NOT `+pendingTwin+`
 AND (auto=0 OR (consent_at IS NOT NULL AND audience='public' AND scheduled>=?))
 RETURNING status`, ms, ms, id, now.Add(-core.LateLimit).UnixMilli()).Scan(&status)
	if errors.Is(err, sql.ErrNoRows) {
		return "", core.ErrConflict
	}
	if err != nil {
		return "", err
	}
	return status, tx.Commit()
}
