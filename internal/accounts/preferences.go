package accounts

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/elcomware/social-studio/internal/preferences"
)

const preferenceSchema = `CREATE TABLE IF NOT EXISTS account_preferences(
 account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 workspace TEXT NOT NULL REFERENCES project_spaces(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL CHECK(revision>0), payload BLOB NOT NULL,
 PRIMARY KEY(account,workspace))`

// Personal preferences are never team defaults. The verified account and
// selected workspace form the key. Project transfer may be entirely disabled.
func (s *service) preferences(w http.ResponseWriter, r *http.Request, u identity, fail func(int, string)) {
	ctx := r.Context()
	unavailable := func() { fail(503, "Preferences unavailable. Your local settings are unchanged.") }
	if r.URL.ForceQuery || r.URL.RawPath != "" || r.Method != "GET" && r.Method != "PUT" {
		fail(400, "Check the request.")
		return
	}
	var next preferences.Record
	if r.Method == "PUT" {
		var err error
		next, err = preferences.Request(r)
		if err != nil {
			fail(400, "Check your preferences.")
			return
		}
	}
	grant, err := s.membership(ctx, u.AccountID)
	if err != nil {
		unavailable()
		return
	}
	id := space(ctx, u.AccountID)
	if !grant.Allows("projects.read") || grant.ID != id {
		fail(403, "Workspace unavailable.")
		return
	}
	// Keep compare-and-swap in one SQLite statement, including first creation.
	if r.Method == "PUT" {
		prev := next.Revision
		next.Revision++
		body, err := json.Marshal(next)
		if err != nil {
			unavailable()
			return
		}
		var result sql.Result
		if prev == 0 {
			result, err = s.db.ExecContext(ctx, `INSERT INTO account_preferences(account,workspace,revision,payload)
    VALUES(?,?,1,?) ON CONFLICT(account,workspace) DO NOTHING`, u.AccountID, id, body)
		} else {
			result, err = s.db.ExecContext(ctx, `UPDATE account_preferences SET revision=revision+1,payload=?
    WHERE account=? AND workspace=? AND revision=?`, body, u.AccountID, id, prev)
		}
		if err != nil {
			unavailable()
			return
		}
		changed, err := result.RowsAffected()
		if err != nil {
			unavailable()
			return
		}
		if changed == 1 {
			_ = json.NewEncoder(w).Encode(next)
			return
		}
	}
	var current preferences.Record
	var raw []byte
	var rev int64
	err = s.db.QueryRowContext(ctx, "SELECT revision,payload FROM account_preferences WHERE account=? AND workspace=?", u.AccountID, id).Scan(&rev, &raw)
	if err == nil {
		current, err = preferences.Read(bytes.NewReader(raw), false)
		if err != nil || current.Revision != rev {
			unavailable()
			return
		}
	} else if !errors.Is(err, sql.ErrNoRows) {
		unavailable()
		return
	}
	if r.Method == "PUT" {
		w.WriteHeader(409)
	}
	_ = json.NewEncoder(w).Encode(current)
}
