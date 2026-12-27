package publishing

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

type store struct{ db *sql.DB }

func (s store) init() error {
	_, err := s.db.Exec(`CREATE TABLE IF NOT EXISTS deliveries(
 id TEXT PRIMARY KEY,
 channel TEXT NOT NULL, project TEXT NOT NULL, scheduled INTEGER NOT NULL,
 caption TEXT NOT NULL, alt TEXT NOT NULL, image TEXT NOT NULL,
 auto INTEGER NOT NULL, account TEXT NOT NULL, consent_at INTEGER,
 status TEXT NOT NULL, receipt TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '',
 updated INTEGER NOT NULL,
 CHECK ((auto=0 AND account='' AND consent_at IS NULL) OR
 (auto=1 AND account<>'' AND consent_at IS NOT NULL))
 );
 CREATE INDEX IF NOT EXISTS deliveries_due ON deliveries(status,channel,scheduled);`)
	if err != nil {
		return err
	}
	// Add scheduling metadata without rebuilding the table or rewriting
	// approved media. Existing queues retain their original UTC instants.
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, col := range []string{"time_zone", "local_time", "replaced_by", "revision", "audience", "subject", "blocked_by", "profile_id", "series_id", "styles"} {
		var exists bool
		if err = tx.QueryRow("SELECT EXISTS(SELECT 1 FROM pragma_table_info('deliveries') WHERE name=?)", col).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			if _, err = tx.Exec("ALTER TABLE deliveries ADD COLUMN " + col + " TEXT"); err != nil {
				return err
			}
		}
	}
	if _, err = tx.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS delivery_revision ON deliveries(channel,account,revision,scheduled)
 WHERE auto=1 AND status IN ('queued','sending','published','unknown')`); err != nil {
		return err
	}
	if _, err = tx.Exec(reliabilityTables); err != nil {
		return err
	}
	if _, err = tx.Exec(profileSchema + disconnectSchema); err != nil {
		return err
	}
	if err = initApprovals(tx); err != nil {
		return err
	}
	return tx.Commit()
}

func changed(result sql.Result, err error) error {
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n == 0 {
		return core.ErrConflict
	}
	return err
}

func (s store) Schedule(ctx context.Context, v core.Snapshot, now time.Time) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if v.Auto && !v.GrantExpiry.IsZero() {
		var blocked bool
		if err = tx.QueryRowContext(ctx, declined, v.Channel, v.Account, v.Subject, v.GrantExpiry.UnixMilli()).Scan(&blocked); err != nil {
			return err
		}
		if blocked {
			return core.ErrGrant
		}
	}
	if v.Target != nil {
		var ok bool
		if err = tx.QueryRowContext(ctx, "SELECT EXISTS (SELECT 1 FROM social_profiles WHERE id=? AND channel=? AND removed IS NULL)", v.Target.ID, v.Channel).Scan(&ok); err != nil {
			return err
		}
		if !ok {
			return core.ErrTarget
		}
	}
	if v.SeriesID != "" {
		if err = changed(tx.ExecContext(ctx, "INSERT INTO series_media(id,image) VALUES (?,?) ON CONFLICT DO NOTHING", v.SeriesID, v.Image)); err != nil {
			return err
		}
	}
	content, err := json.Marshal([3]string{v.Caption, v.Alt, v.Image})
	if err != nil {
		return err
	}
	revision := sha256.Sum256(content)
	if err = scheduleOccurrence(ctx, tx, v, now, revision); err != nil {
		return err
	}
	for _, next := range v.Following {
		v.ID, v.ScheduledAt, v.LocalTime = next.ID, next.ScheduledAt.UTC(), next.LocalTime
		if err = scheduleOccurrence(ctx, tx, v, now, revision); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func scheduleOccurrence(ctx context.Context, tx *sql.Tx, v core.Snapshot, now time.Time, revision [32]byte) error {
	var err error
	var consent, audience any
	status := core.Queued
	if v.Auto {
		consent = now.UnixMilli()
	} else if !v.ScheduledAt.After(now) {
		status = core.Manual
	}
	if v.Review != nil {
		status = core.Awaiting
		audience = v.Review.Audience
	}
	if v.Replaces != "" {
		// A concurrent worker may already have claimed the original delivery.
		// Any conflict inserting the replacement restores the original intact.
		err = changed(tx.ExecContext(ctx, `UPDATE deliveries SET replaced_by=?,
 status=CASE WHEN status='failed' THEN status ELSE 'cancelled' END,
 updated=CASE WHEN status='failed' THEN updated ELSE ? END
 WHERE id=? AND status IN ('queued','manual','failed') AND replaced_by IS NULL AND audience IS NULL`, v.ID, now.UnixMilli(), v.Replaces))
		if err != nil {
			return err
		}
	}
	if v.QueueLimit > 0 {
		var count int
		if err := tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM deliveries WHERE status IN ('queued','sending','manual','awaiting')").Scan(&count); err != nil {
			return err
		}
		if count >= v.QueueLimit {
			return core.ErrAccess
		}
	}
	// The insert and these checks share one transaction. An uncertain send
	// cannot be retried by changing only the time, project label or handoff mode.
	var pending, duplicate, limited bool
	err = tx.QueryRowContext(ctx, `WITH matching AS (
      SELECT status,scheduled,auto,COALESCE(profile_id,'') AS profile FROM deliveries WHERE channel=? AND (auto=0 OR ?=0 OR account=?)
        AND (revision=? OR (revision IS NULL AND caption=? AND alt=? AND image=?))
    ) SELECT EXISTS(SELECT 1 FROM matching WHERE status IN ('sending','unknown')),
      EXISTS(SELECT 1 FROM matching WHERE status IN ('queued','published','manual','confirmed','awaiting') AND (auto=1 OR ?=1 OR profile='' OR ?='' OR profile=?) AND (scheduled=? OR (?=1 AND scheduled BETWEEN ? AND ?))),
      EXISTS(SELECT 1 FROM delivery_limits WHERE channel=? AND account=? AND until_ms>?)`,
		v.Channel, v.Auto, v.Account, revision[:], v.Caption, v.Alt, v.Image, v.Auto, v.ProfileID, v.ProfileID, v.ScheduledAt.UnixMilli(), !v.ScheduledAt.After(now), now.Add(-time.Minute).UnixMilli(), now.UnixMilli(),
		v.Channel, v.Account, max(v.ScheduledAt.UnixMilli(), now.UnixMilli())).Scan(&pending, &duplicate, &limited)
	if err != nil {
		return err
	}
	if pending {
		return core.ErrPending
	}
	if duplicate {
		return core.ErrConflict
	}
	if limited {
		return core.ErrCooldown
	}
	styles, err := json.Marshal(v.Styles)
	if err != nil {
		return err
	}
	image := v.Image
	if v.SeriesID != "" {
		image = ""
	}
	err = changed(tx.ExecContext(ctx, `INSERT INTO deliveries
 (id,channel,project,scheduled,caption,alt,image,auto,account,consent_at,status,updated,time_zone,local_time,revision,audience,subject,profile_id,series_id,styles)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULLIF(?,''),NULLIF(?,''),NULLIF(?,'null')) ON CONFLICT DO NOTHING`,
		v.ID, v.Channel, v.Project, v.ScheduledAt.UnixMilli(), v.Caption, v.Alt, image, v.Auto, v.Account, consent, status, now.UnixMilli(), v.TimeZone, v.LocalTime, revision[:], audience, v.Subject, v.ProfileID, v.SeriesID, string(styles)))
	if err != nil {
		return err
	}
	if v.Review != nil {
		if err = requestApproval(ctx, tx, v, revision); err != nil {
			return err
		}
	}
	return nil
}

func (s store) ForReplacement(ctx context.Context, id string) (core.Snapshot, error) {
	var v core.Snapshot
	var styles string
	err := s.db.QueryRowContext(ctx, `SELECT channel,project,caption,alt,image,auto,account,COALESCE(profile_id,''),COALESCE(styles,'null')
 FROM deliveries WHERE id=? AND status IN ('queued','manual','failed') AND replaced_by IS NULL AND audience IS NULL`, id).Scan(&v.Channel, &v.Project, &v.Caption, &v.Alt, &v.Image, &v.Auto, &v.Account, &v.ProfileID, &styles)
	if err == nil {
		err = json.Unmarshal([]byte(styles), &v.Styles)
	}
	if errors.Is(err, sql.ErrNoRows) {
		return v, core.ErrConflict
	}
	return v, err
}

func (s store) ConfirmManual(ctx context.Context, id string, now time.Time) error {
	return changed(s.db.ExecContext(ctx, `UPDATE deliveries SET status='confirmed',updated=?
 WHERE id=? AND auto=0 AND status='manual' AND scheduled<=? AND receipt='' AND NOT `+pendingTwin, now.UnixMilli(), id, now.UnixMilli()))
}

func (s store) List(ctx context.Context) ([]core.Delivery, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id,channel,project,scheduled,caption,alt,auto,account,status,receipt,error,updated,
 COALESCE(time_zone,'UTC'),COALESCE(local_time,''),COALESCE(replaced_by,''),
 (SELECT MAX(c.checked) FROM delivery_checks c WHERE c.delivery=deliveries.id),
 (SELECT l.until_ms FROM delivery_limits l WHERE l.channel=deliveries.channel AND l.account=deliveries.account AND deliveries.status IN ('queued','failed','unknown'))
, a.body,a.approver,a.approved_at,a.invalidated, COALESCE(`+manualCandidate+`,0),COALESCE(series_id,''),COALESCE(profile_id,''),COALESCE(styles,'null'),
 (SELECT json_object('id',p.id,'name',p.name,'handle',p.handle,'channel',p.channel,'kind',p.kind) FROM social_profiles p WHERE p.id=deliveries.profile_id)
 FROM deliveries LEFT JOIN delivery_approvals a ON a.delivery=deliveries.id ORDER BY scheduled DESC,id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []core.Delivery{}
	for rows.Next() {
		var v core.Delivery
		var at, updated int64
		var checked, retry, approved, invalidated sql.NullInt64
		var body, approver, profile sql.NullString
		var profileID, styles string
		if err = rows.Scan(&v.ID, &v.Channel, &v.Project, &at, &v.Caption, &v.Alt, &v.Auto, &v.Account, &v.Status, &v.Receipt, &v.Error, &updated, &v.TimeZone, &v.LocalTime, &v.ReplacedBy, &checked, &retry, &body, &approver, &approved, &invalidated, &v.ManualFallback, &v.SeriesID, &profileID, &styles, &profile); err != nil {
			return nil, err
		}
		if styles != "null" {
			if err = json.Unmarshal([]byte(styles), &v.Styles); err != nil {
				return nil, err
			}
		}
		if profileID != "" {
			if !profile.Valid || json.Unmarshal([]byte(profile.String), &v.Target) != nil {
				return nil, core.ErrTarget
			}
		}
		if body.Valid {
			v.Approval, err = readApproval(body.String, approver, approved, invalidated)
			if err != nil {
				return nil, err
			}
		}
		v.ScheduledAt = time.UnixMilli(at).UTC()
		if v.LocalTime == "" {
			v.LocalTime = v.ScheduledAt.Format("2006-01-02T15:04")
		}
		stamp := time.UnixMilli(updated).UTC()
		if v.Status == core.Published && v.Receipt != "" {
			v.VerifiedAt = &stamp
		}
		if v.Status == core.Confirmed {
			v.ConfirmedAt = &stamp
		}
		if checked.Valid {
			at := time.UnixMilli(checked.Int64).UTC()
			v.CheckedAt = &at
		}
		if retry.Valid {
			at := time.UnixMilli(retry.Int64).UTC()
			v.RetryAt = &at
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

func (s store) Cancel(ctx context.Context, id string) error {
	return changed(s.db.ExecContext(ctx, `UPDATE deliveries SET status='cancelled',updated=?
 WHERE id=? AND status IN ('queued','manual','awaiting','held')`, time.Now().UnixMilli(), id))
}

func (s store) Media(ctx context.Context, id string) (string, error) {
	var image string
	var held bool
	err := s.db.QueryRowContext(ctx, "SELECT "+savedImage+",(auto=0 AND "+pendingTwin+") OR status='held' FROM deliveries WHERE id=?", id).Scan(&image, &held)
	if held {
		return "", core.ErrPending
	}
	if errors.Is(err, sql.ErrNoRows) {
		return "", core.ErrMissing
	}
	return image, err
}

// One atomic statement claims the next due delivery. No connection is held
// across slow provider calls, even when the app uses a single SQLite connection.
func (s store) Claim(ctx context.Context, channel string, now time.Time) (core.Snapshot, error) {
	var v core.Snapshot
	var at int64
	var reviewed sql.NullString
	err := s.db.QueryRowContext(ctx, `UPDATE deliveries SET status='sending',updated=?
 WHERE id=(SELECT id FROM deliveries WHERE status='queued' AND channel=? AND auto=1
 AND (audience IS NULL OR (audience='public' AND EXISTS(SELECT 1 FROM delivery_approvals a
 WHERE a.delivery=deliveries.id AND a.approved_at IS NOT NULL AND a.invalidated IS NULL)))
 AND consent_at IS NOT NULL AND scheduled BETWEEN ? AND ?
 AND NOT `+pendingTwin+` AND NOT EXISTS(
 SELECT 1 FROM delivery_limits l WHERE l.channel=deliveries.channel AND l.account=deliveries.account AND l.until_ms>?)
 ORDER BY scheduled,id LIMIT 1)
 RETURNING id,channel,project,scheduled,caption,alt,`+savedImage+`,auto,account,COALESCE(subject,''),scheduled>consent_at,
 (SELECT body FROM delivery_approvals a WHERE a.delivery=deliveries.id AND a.approved_at IS NOT NULL AND a.invalidated IS NULL)`,
		now.UnixMilli(), channel, now.Add(-core.LateLimit).UnixMilli(), now.UnixMilli(), now.UnixMilli()).Scan(
		&v.ID, &v.Channel, &v.Project, &at, &v.Caption, &v.Alt, &v.Image, &v.Auto, &v.Account, &v.Subject, &v.Later, &reviewed)
	if errors.Is(err, sql.ErrNoRows) {
		return v, core.ErrMissing
	}
	v.ScheduledAt = time.UnixMilli(at).UTC()
	if err == nil && reviewed.Valid {
		var a core.Approval
		if err = json.Unmarshal([]byte(reviewed.String), &a); err != nil {
			return v, err
		}
		v.Review = &a.ApprovalSource
		v.ImageSetProof = a.ImageSetProof
		raw, err := json.Marshal([3]string{v.Caption, v.Alt, v.Image})
		if err != nil {
			return v, err
		}
		current, err := approvalFor(v, sha256.Sum256(raw))
		if err != nil {
			return v, err
		}
		v.Approved = a.Fingerprint == current.Fingerprint
		if !v.Approved {
			_, err = s.db.ExecContext(ctx, "UPDATE deliveries SET status='held',error='Delivery no longer matches the approved output.' WHERE id=? AND status='sending'", v.ID)
			if err != nil {
				return v, err
			}
			return core.Snapshot{}, core.ErrMissing
		}
	}
	return v, err
}

func (s store) Advance(ctx context.Context, now time.Time) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	affected, err := tx.ExecContext(ctx, `UPDATE deliveries SET status=CASE
 WHEN status='sending' THEN 'unknown' WHEN auto=1 THEN 'failed' ELSE 'manual' END,
 error=CASE
 WHEN status='sending' THEN 'Interrupted delivery. Check the account before rescheduling.'
 WHEN auto=1 THEN 'Posting window missed. Review and schedule again.'
 ELSE '' END, updated=?
 WHERE (status='sending' AND updated<?) OR
 (status='queued' AND ((auto=0 AND scheduled<=? AND NOT `+pendingTwin+`) OR (auto=1 AND scheduled<?)))`,
		now.UnixMilli(), now.Add(-2*time.Minute).UnixMilli(), now.UnixMilli(), now.Add(-core.LateLimit).UnixMilli())
	if err != nil {
		return err
	}
	n, err := affected.RowsAffected()
	if err != nil {
		return err
	}
	if n > 0 {
		if err = retireDuplicates(ctx, tx, now); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s store) Due(ctx context.Context) (int, error) {
	var count int
	err := s.db.QueryRowContext(ctx, "SELECT count(*) FROM deliveries WHERE status='manual' AND NOT "+pendingTwin).Scan(&count)
	return count, err
}
