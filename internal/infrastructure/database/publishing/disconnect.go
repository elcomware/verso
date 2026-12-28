package publishingdb

import (
	"context"
	"database/sql"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

const declined = `SELECT EXISTS(SELECT 1 FROM channel_disconnects
 WHERE channel=? AND account=? AND subject=? AND through_ms>=?)`

// Never reinterpret an attempt in flight as a safe retry. Changing status to
// held also invalidates the corresponding approval in the same transaction.
func holdIdentity(ctx context.Context, tx *sql.Tx, k core.ConnectionKey, now time.Time) (int64, error) {
	r, err := tx.ExecContext(ctx, `UPDATE deliveries SET status='held',updated=?,blocked_by='grant',
      error='Publishing access changed. Review the account and prepare a new delivery.'
      WHERE auto=1 AND channel=? AND account=? AND subject=?
      AND status IN ('queued','awaiting','sending') AND receipt=''
      AND NOT EXISTS(SELECT 1 FROM delivery_attempts a WHERE a.id=deliveries.id)`,
		now.UnixMilli(), k.Channel, k.Account, k.Subject)
	if err != nil {
		return 0, err
	}
	return r.RowsAffected()
}

func (s Repository) Disconnect(ctx context.Context, k core.ConnectionKey, now time.Time) (int64, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	if err = changed(tx.ExecContext(ctx, `INSERT INTO channel_disconnects VALUES(?,?,?,?)
        ON CONFLICT(channel,account,subject) DO UPDATE SET through_ms=excluded.through_ms
        WHERE through_ms<excluded.through_ms`, k.Channel, k.Account, k.Subject, k.ExpiresAt.UnixMilli())); err != nil {
		return 0, err
	}
	n, err := holdIdentity(ctx, tx, k, now)
	if err != nil {
		return 0, err
	}
	return n, tx.Commit()
}

// AcceptsGrant fails closed if a local disconnect cannot be checked.
func (s Repository) AcceptsGrant(channel, account, subject string, expiry time.Time) bool {
	var blocked bool
	err := s.db.QueryRow(declined, channel, account, subject, expiry.UnixMilli()).Scan(&blocked)
	return err == nil && !blocked
}

func (s Repository) PendingIdentities(ctx context.Context) (map[core.ConnectionKey]bool, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT DISTINCT channel,account,subject FROM deliveries
      WHERE auto=1 AND status IN ('queued','awaiting','sending') AND subject IS NOT NULL`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	pending := make(map[core.ConnectionKey]bool)
	for rows.Next() {
		var k core.ConnectionKey
		if err = rows.Scan(&k.Channel, &k.Account, &k.Subject); err != nil {
			return nil, err
		}
		pending[k] = true
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	return pending, nil
}

func (s Repository) HoldIdentities(ctx context.Context, pending map[core.ConnectionKey]bool, now time.Time) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for k := range pending {
		if _, err = holdIdentity(ctx, tx, k, now); err != nil {
			return err
		}
	}
	return tx.Commit()
}
