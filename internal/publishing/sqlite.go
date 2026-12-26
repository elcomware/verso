package publishing

import (
	"context"
	"database/sql"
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
	return err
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
	var consent any
	status := core.Queued
	if v.Auto {
		consent = now.UnixMilli()
	} else if !v.ScheduledAt.After(now) {
		status = core.Manual
	}
	return changed(s.db.ExecContext(ctx, `INSERT INTO deliveries
 (id,channel,project,scheduled,caption,alt,image,auto,account,consent_at,status,updated)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
		v.ID, v.Channel, v.Project, v.ScheduledAt.UnixMilli(), v.Caption, v.Alt, v.Image, v.Auto, v.Account, consent, status, now.UnixMilli()))
}

func (s store) List(ctx context.Context) ([]core.Delivery, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id,channel,project,scheduled,caption,alt,auto,account,status,receipt,error
 FROM deliveries ORDER BY scheduled DESC,id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []core.Delivery{}
	for rows.Next() {
		var v core.Delivery
		var at int64
		if err = rows.Scan(&v.ID, &v.Channel, &v.Project, &at, &v.Caption, &v.Alt, &v.Auto, &v.Account, &v.Status, &v.Receipt, &v.Error); err != nil {
			return nil, err
		}
		v.ScheduledAt = time.UnixMilli(at).UTC()
		out = append(out, v)
	}
	return out, rows.Err()
}

func (s store) Cancel(ctx context.Context, id string) error {
	return changed(s.db.ExecContext(ctx, `UPDATE deliveries SET status='cancelled',updated=?
 WHERE id=? AND status IN ('queued','manual')`, time.Now().UnixMilli(), id))
}

func (s store) Media(ctx context.Context, id string) (string, error) {
	var image string
	err := s.db.QueryRowContext(ctx, "SELECT image FROM deliveries WHERE id=?", id).Scan(&image)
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
	err := s.db.QueryRowContext(ctx, `UPDATE deliveries SET status='sending',updated=?
 WHERE id=(SELECT id FROM deliveries WHERE status='queued' AND channel=? AND auto=1
 AND consent_at IS NOT NULL AND scheduled BETWEEN ? AND ?
 ORDER BY scheduled,id LIMIT 1)
 RETURNING id,channel,project,scheduled,caption,alt,image,auto,account`,
		now.UnixMilli(), channel, now.Add(-core.LateLimit).UnixMilli(), now.UnixMilli()).Scan(
		&v.ID, &v.Channel, &v.Project, &at, &v.Caption, &v.Alt, &v.Image, &v.Auto, &v.Account)
	if errors.Is(err, sql.ErrNoRows) {
		return v, core.ErrMissing
	}
	v.ScheduledAt = time.UnixMilli(at).UTC()
	return v, err
}

func (s store) Finish(ctx context.Context, id string, out core.Outcome, now time.Time) error {
	return changed(s.db.ExecContext(ctx, `UPDATE deliveries SET status=?,receipt=?,error=?,updated=?
 WHERE id=? AND status='sending'`, out.Status, out.Receipt, out.Error, now.UnixMilli(), id))
}

func (s store) Advance(ctx context.Context, now time.Time) error {
	_, err := s.db.ExecContext(ctx, `UPDATE deliveries SET status=CASE
 WHEN status='sending' THEN 'unknown' WHEN auto=1 THEN 'failed' ELSE 'manual' END,
 error=CASE
 WHEN status='sending' THEN 'Interrupted delivery. Check the account before rescheduling.'
 WHEN auto=1 THEN 'Posting window missed. Review and schedule again.'
 ELSE '' END, updated=?
 WHERE (status='sending' AND updated<?) OR
 (status='queued' AND ((auto=0 AND scheduled<=?) OR (auto=1 AND scheduled<?)))`,
		now.UnixMilli(), now.Add(-2*time.Minute).UnixMilli(), now.UnixMilli(), now.Add(-core.LateLimit).UnixMilli())
	return err
}
