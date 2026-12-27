package publishing

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

// Attempt records contain only provider object IDs, never upload URLs,
// credentials or API payloads. Keep checks append-only for later review.
const reliabilityTables = `
CREATE TABLE IF NOT EXISTS delivery_attempts(
 id TEXT PRIMARY KEY, started INTEGER NOT NULL, author TEXT NOT NULL, media TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS delivery_checks(
 delivery TEXT NOT NULL, checked INTEGER NOT NULL, status TEXT NOT NULL, receipt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS checks_by_delivery ON delivery_checks(delivery, checked);
CREATE TABLE IF NOT EXISTS delivery_limits(
 channel TEXT NOT NULL, account TEXT NOT NULL, until_ms INTEGER NOT NULL,
 strikes INTEGER NOT NULL, PRIMARY KEY(channel,account)
);
CREATE INDEX IF NOT EXISTS receipts_by_account ON deliveries(channel, account, receipt)
 WHERE status='published';
CREATE INDEX IF NOT EXISTS uncertain_deliveries ON deliveries(channel, revision)
 WHERE status IN ('sending', 'unknown');`

// A manual handoff has no account identity. While an automatic send is
// uncertain the same creative is held for that channel regardless of time.
// For pre-revision rows compare the original content directly.
const sameCreative = `pending.channel=deliveries.channel
 AND (deliveries.auto=0 OR pending.account=deliveries.account)
 AND (pending.revision=deliveries.revision OR (
   (pending.revision IS NULL OR deliveries.revision IS NULL)
   AND pending.caption=deliveries.caption AND pending.alt=deliveries.alt AND CASE WHEN pending.series_id IS NULL THEN pending.image
   ELSE (SELECT m.image FROM series_media m WHERE m.id=pending.series_id) END=` + savedImage + `))`

const pendingTwin = `EXISTS(SELECT 1 FROM deliveries AS pending
 WHERE pending.status IN ('sending','unknown') AND ` + sameCreative + `)`

// A different approval prepared before the timeout must not become a silent
// retry after a subsequent review. Retire it without sending or confirming it.
func retireDuplicates(ctx context.Context, tx *sql.Tx, now time.Time) error {
	_, err := tx.ExecContext(ctx, `UPDATE deliveries SET status='cancelled', updated=?, error=?
    WHERE status IN ('queued','manual') AND EXISTS(
      SELECT 1 FROM deliveries AS pending
      WHERE pending.status='unknown' AND `+sameCreative+` )`, now.UnixMilli(), core.ErrPending.Error())
	return err
}

func (s store) RecordAttempt(ctx context.Context, id string, a core.Attempt) error {
	return changed(s.db.ExecContext(ctx, `INSERT INTO delivery_attempts(id,started,author,media)
      SELECT id,?,?,? FROM deliveries WHERE id=? AND auto=1 AND status='sending'
      ON CONFLICT DO NOTHING`, a.At.UnixMilli(), a.Author, a.Media, id))
}

func (s store) ForReview(ctx context.Context, id string, now time.Time) (core.Review, error) {
	v := core.Review{ID: id}
	var started, until int64
	err := s.db.QueryRowContext(ctx, `SELECT d.channel,d.account,d.caption,d.alt,COALESCE(d.subject,''),a.started,a.author,a.media,COALESCE(l.until_ms,0)
      FROM deliveries d JOIN delivery_attempts a ON a.id=d.id
      LEFT JOIN delivery_limits l ON l.channel=d.channel AND l.account=d.account
      WHERE d.id=? AND d.auto=1 AND d.status='unknown'`, id).Scan(
		&v.Channel, &v.Account, &v.Caption, &v.Alt, &v.Subject, &started, &v.Author, &v.Media, &until)
	if errors.Is(err, sql.ErrNoRows) {
		return v, core.ErrConflict
	}
	if err != nil {
		return v, err
	}
	if until > now.UnixMilli() {
		return v, core.ErrCooldown
	}
	v.At = time.UnixMilli(started).UTC()
	return v, nil
}

func (s store) RecordReview(ctx context.Context, id string, out core.Outcome, now time.Time) error {
	return s.record(ctx, id, out, now, true)
}

func (s store) Finish(ctx context.Context, id string, out core.Outcome, now time.Time) error {
	return s.record(ctx, id, out, now, false)
}

func (s store) record(ctx context.Context, id string, out core.Outcome, now time.Time, review bool) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	previous := core.Sending
	if review {
		previous = core.Unknown
	}
	// Compare-and-set also prevents late verification overwriting a successful
	// result. A receipt cannot establish success for a second job.
	var channel, account string
	err = tx.QueryRowContext(ctx, `UPDATE deliveries SET status=?,receipt=?,error=?,updated=?,blocked_by=?
      WHERE id=? AND status=? AND (?='' OR NOT EXISTS(
        SELECT 1 FROM deliveries d WHERE d.channel=deliveries.channel
        AND d.account=deliveries.account AND d.receipt=? AND d.status='published'))
      RETURNING channel,account`, out.Status, out.Receipt, out.Error, now.UnixMilli(), out.BlockedBy, id, previous, out.Receipt, out.Receipt).Scan(&channel, &account)
	// A reused receipt is itself an uncertain outcome. Do not leave it in
	// flight until the stale-claim timer, and never attach the reused ID.
	reused := errors.Is(err, sql.ErrNoRows) && out.Receipt != ""
	if reused {
		out = core.Outcome{Status: core.Unknown, Error: "The provider receipt already belongs to another post. Verify the destination."}
		err = tx.QueryRowContext(ctx, `UPDATE deliveries SET status='unknown',error=?,updated=?
          WHERE id=? AND status=? RETURNING channel,account`, out.Error, now.UnixMilli(), id, previous).Scan(&channel, &account)
	}
	if errors.Is(err, sql.ErrNoRows) {
		return core.ErrConflict
	}
	if err != nil {
		return err
	}
	if review {
		if _, err = tx.ExecContext(ctx, `INSERT INTO delivery_checks(delivery,checked,status,receipt)
          VALUES(?,?,?,?)`, id, now.UnixMilli(), out.Status, out.Receipt); err != nil {
			return err
		}
	}
	if out.Status == core.Unknown {
		if err = retireDuplicates(ctx, tx, now); err != nil {
			return err
		}
	}
	if limit := out.Cooldown; limit != nil {
		if err = saveCooldown(ctx, tx, channel, account, *limit, now); err != nil {
			return err
		}
	} else if out.Status == core.Published {
		if _, err = tx.ExecContext(ctx, `DELETE FROM delivery_limits WHERE channel=? AND account=? AND until_ms<=?`, channel, account, now.UnixMilli()); err != nil {
			return err
		}
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	if reused && review {
		return core.ErrConflict
	}
	return nil
}

func saveCooldown(ctx context.Context, tx *sql.Tx, channel, account string, limit core.Cooldown, now time.Time) error {
	var strikes int
	err := tx.QueryRowContext(ctx, `SELECT strikes FROM delivery_limits WHERE channel=? AND account=? AND until_ms>?`,
		channel, account, now.Add(-time.Hour).UnixMilli()).Scan(&strikes)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	// If the provider gave no usable reset, double from one to 32 minutes.
	// A valid longer provider hold is never shortened.
	until := limit.Until
	if limit.Delay > 0 {
		until = now.Add(limit.Delay)
	}
	if !until.After(now) {
		until = now.Add(time.Minute << min(max(strikes, 0), 5))
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO delivery_limits(channel,account,until_ms,strikes)
      VALUES(?,?,?,?) ON CONFLICT(channel,account) DO UPDATE SET
      until_ms=MAX(until_ms,excluded.until_ms), strikes=excluded.strikes`, channel, account, until.UnixMilli(), min(strikes+1, 6))
	return err
}
