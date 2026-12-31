package accounts

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
)

// A device name and expiry may match several sessions. Use a caller-scoped
// opaque reference, never a login token, stored digest, or reusable account ID.
func (u identity) deviceRef(target []byte) string {
	mac := hmac.New(sha256.New, u.sessionDigest[:])
	mac.Write([]byte("verso/device-sign-out/v1"))
	mac.Write(target)
	return hex.EncodeToString(mac.Sum(nil)[:16])
}

func (s *service) removeDevice(ctx context.Context, u identity, ref string) (bool, error) {
	current := u.sessionDigest[:]
	rows, err := s.db.QueryContext(ctx, `SELECT digest FROM sessions WHERE account=? AND digest<>? AND until>?`, u.AccountID, current, s.now().Unix())
	if err != nil {
		return false, err
	}
	defer rows.Close()
	var target []byte
	for rows.Next() {
		var d []byte
		if err := rows.Scan(&d); err != nil {
			return false, err
		}
		if hmac.Equal([]byte(u.deviceRef(d)), []byte(ref)) {
			target = d
			break
		}
	}
	if err := rows.Err(); err != nil {
		return false, err
	}
	if err := rows.Close(); err != nil {
		return false, err
	}
	if target == nil {
		return false, nil
	}
	// Recheck both sessions at the write, in case the list changed meanwhile.
	now := s.now().Unix()
	result, err := s.db.ExecContext(ctx, `DELETE FROM sessions
    WHERE digest=? AND account=? AND digest<>? AND until>?
    AND EXISTS (SELECT 1 FROM sessions WHERE account=? AND digest=? AND until>?)`,
		target, u.AccountID, current, now, u.AccountID, current, now)
	if err != nil {
		return false, err
	}
	count, err := result.RowsAffected()
	if err != nil || count != 1 {
		return false, err
	}
	s.forgetGoogle(u.AccountID, string(target), false)
	return true, nil
}
