package publishing

import (
	"context"
	"database/sql"
	"net/http"
	"time"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

// Only the host can approve a connection. An owner may decline its use in
// one workspace. Keep that decision across restarts and stale grant files.
const disconnectSchema = `
CREATE TABLE IF NOT EXISTS channel_disconnects(
 channel TEXT NOT NULL, account TEXT NOT NULL, subject TEXT NOT NULL,
 through_ms INTEGER NOT NULL, PRIMARY KEY(channel,account,subject)
);
CREATE INDEX IF NOT EXISTS pending_identities ON deliveries(channel,account,subject)
 WHERE auto=1 AND status IN ('queued','awaiting','sending');`

const declined = `SELECT EXISTS(SELECT 1 FROM channel_disconnects
 WHERE channel=? AND account=? AND subject=? AND through_ms>=?)`

func (s store) approvedByWorkspace(source core.GrantSource) core.GrantSource {
	return func(channel, account string) core.Grant {
		g := source(channel, account)
		if !g.Approved {
			return core.Grant{}
		}
		var blocked bool
		if err := s.db.QueryRow(declined, channel, account, g.Subject, g.ExpiresAt.UnixMilli()).Scan(&blocked); err != nil || blocked {
			return core.Grant{}
		}
		return g
	}
}

type connectionKey struct {
	Channel, Account, Subject string
	ExpiresAt                 time.Time
}

func (k connectionKey) current(q core.Queue) bool {
	for _, ch := range q.Channels() {
		if ch.ID != k.Channel {
			continue
		}
		for _, c := range ch.Accounts {
			if c.Account == k.Account && c.Subject == k.Subject && c.ExpiresAt.Equal(k.ExpiresAt) {
				return true
			}
		}
	}
	return false
}

// Never reinterpret an attempt in flight as a safe retry. Changing status to
// held also invalidates the corresponding approval in the same transaction.
func holdIdentity(ctx context.Context, tx *sql.Tx, k connectionKey, now time.Time) (int64, error) {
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

func (s store) disconnect(ctx context.Context, q core.Queue, k connectionKey) (int64, error) {
	if !k.current(q) {
		return 0, core.ErrConflict
	}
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
	n, err := holdIdentity(ctx, tx, k, q.Now().UTC())
	if err != nil {
		return 0, err
	}
	return n, tx.Commit()
}

// A grant withdrawn by the host while Studio is open also retires future
// jobs. Keep the final per-upload and per-post preflight for changes between
// sweeps. Gather identities before reading grants on single-connection stores.
func (s store) recheckIdentities(ctx context.Context, q core.Queue) error {
	rows, err := s.db.QueryContext(ctx, `SELECT DISTINCT channel,account,subject FROM deliveries
      WHERE auto=1 AND status IN ('queued','awaiting','sending') AND subject IS NOT NULL`)
	if err != nil {
		return err
	}
	pending := make(map[connectionKey]bool)
	for rows.Next() {
		var k connectionKey
		if err = rows.Scan(&k.Channel, &k.Account, &k.Subject); err != nil {
			rows.Close()
			return err
		}
		pending[k] = true
	}
	if err = rows.Err(); err != nil {
		return err
	}
	if len(pending) == 0 {
		return nil
	}
	for _, channel := range q.Channels() {
		for _, c := range channel.Accounts {
			delete(pending, connectionKey{Channel: channel.ID, Account: c.Account, Subject: c.Subject})
		}
	}
	if len(pending) == 0 {
		return nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for k := range pending {
		if _, err = holdIdentity(ctx, tx, k, q.Now().UTC()); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s store) disconnectHandler(q core.Queue) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var k connectionKey
		if !jsonBody(w, r, 4096, &k) || k.Channel == "" || k.Account == "" || k.Subject == "" || k.ExpiresAt.IsZero() {
			reply(w, nil, core.ErrTarget)
			return
		}
		n, err := s.disconnect(r.Context(), q, k)
		reply(w, map[string]any{"status": "disconnected", "held": n}, err)
	}
}
