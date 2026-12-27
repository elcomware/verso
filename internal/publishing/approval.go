package publishing

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"github.com/elcomware/social-studio/internal/publishing/core"
	"strings"
	"time"
)

// The review snapshot and subsequent decision survive cancellation and
// withdrawal. A new deliverable needs a new ID and a fresh decision.
const approvalTables = `
CREATE TABLE IF NOT EXISTS delivery_approvals (
 delivery TEXT PRIMARY KEY, project_id TEXT NOT NULL, body TEXT NOT NULL,
 approver TEXT, approved_at INTEGER, invalidated INTEGER,
 CHECK ((approved_at IS NULL) = (approver IS NULL))
);
CREATE INDEX IF NOT EXISTS approved_projects ON delivery_approvals(project_id);
CREATE TRIGGER IF NOT EXISTS hold_changed_output
 AFTER UPDATE OF channel,account,subject,auto,caption,alt,image,audience,revision,consent_at,scheduled,project ON deliveries
 WHEN OLD.audience IS NOT NULL AND (OLD.status IN ('awaiting','queued','manual') OR
 (OLD.status='sending' AND NOT EXISTS (SELECT 1 FROM delivery_attempts WHERE id=OLD.id)))
 AND (OLD.channel IS NOT NEW.channel OR OLD.account IS NOT NEW.account OR OLD.subject IS NOT NEW.subject OR OLD.auto IS NOT NEW.auto
 OR OLD.caption IS NOT NEW.caption OR OLD.alt IS NOT NEW.alt OR OLD.image IS NOT NEW.image
 OR OLD.audience IS NOT NEW.audience OR OLD.revision IS NOT NEW.revision
 OR OLD.consent_at IS NOT NEW.consent_at OR OLD.scheduled IS NOT NEW.scheduled OR OLD.project IS NOT NEW.project)
 BEGIN
 UPDATE deliveries SET status='held', updated=CAST(unixepoch('subsec')*1000 AS INTEGER),
   error='The delivery changed. Prepare a new version for approval.' WHERE id=OLD.id;
 END;
CREATE TRIGGER IF NOT EXISTS invalidate_approval
 AFTER UPDATE OF status ON deliveries WHEN NEW.status='held'
 BEGIN
 UPDATE delivery_approvals SET invalidated=NEW.updated WHERE delivery=NEW.id AND invalidated IS NULL;
 END;`

// Every project writer (including restore and sync) invalidates pending
// approvals in the same commit. A claim may still be preparing media.
// Once the provider attempt is recorded, keep its receipt or uncertain
// outcome intact to avoid enabling duplicate posts.
const holdProject = `
 BEGIN
 UPDATE deliveries SET status='held', updated=CAST(unixepoch('subsec')*1000 AS INTEGER),
   error='The project changed. Prepare a new version for approval.'
 WHERE id IN (SELECT delivery FROM delivery_approvals WHERE project_id=OLD.id AND invalidated IS NULL)
 AND (status IN ('awaiting','queued','manual') OR
 (status='sending' AND NOT EXISTS (SELECT 1 FROM delivery_attempts WHERE id=deliveries.id)));
 END;`

func initApprovals(tx *sql.Tx) error {
	if _, err := tx.Exec(approvalTables + threadTable); err != nil {
		return err
	}
	var projects bool
	if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='projects')").Scan(&projects); err != nil || !projects {
		// Standalone queues can still read their pre-existing unbound jobs.
		return err
	}
	_, err := tx.Exec(`CREATE TRIGGER IF NOT EXISTS hold_changed_project
 AFTER UPDATE OF id,document,revision ON projects
 WHEN OLD.id IS NOT NEW.id OR OLD.revision IS NOT NEW.revision OR OLD.document IS NOT NEW.document` + holdProject +
		`CREATE TRIGGER IF NOT EXISTS hold_removed_project AFTER DELETE ON projects` + holdProject)
	return err
}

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
func (s store) Decide(ctx context.Context, id, proof, approver string, now time.Time) (string, error) {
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
