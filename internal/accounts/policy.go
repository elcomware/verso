package accounts

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"os"
	"regexp"
	"time"

	"github.com/elcomware/social-studio/internal/plans"
)

const policySchema = `CREATE TABLE IF NOT EXISTS plan_revisions(
 version INTEGER PRIMARY KEY, actor TEXT NOT NULL, published TEXT NOT NULL,
 restored INTEGER NOT NULL, changes TEXT NOT NULL, snapshot TEXT NOT NULL);`

type revision struct {
	Version   int64    `json:"version"`
	Actor     string   `json:"actor"`
	Published string   `json:"published"`
	Restored  int64    `json:"restored"`
	Changes   []string `json:"changes"`
}
type edit struct {
	Base            int64         `json:"base"`
	Restore         int64         `json:"restore"`
	Draft           *plans.Policy `json:"draft,omitempty"`
	ApplyToExisting bool          `json:"applyToExisting"`
	Preview         bool          `json:"preview"`
}

func (s *service) snapshot(ctx context.Context, version int64) (plans.Policy, int64, error) {
	var p plans.Policy
	var raw string
	err := s.db.QueryRowContext(ctx, "SELECT version,snapshot FROM plan_revisions WHERE version=? OR ?=0 ORDER BY version DESC LIMIT 1", version, version).Scan(&version, &raw)
	if err == nil {
		err = json.Unmarshal([]byte(raw), &p)
	}
	if err == nil {
		// Older immutable snapshots predate the six Studio plates. New
		// drafts must still include explicit switches for every capability.
		for _, rules := range p.Matrix {
			if _, ok := rules["background.19"]; !ok && rules != nil {
				for i := 19; i <= 24; i++ {
					rules[fmt.Sprintf("background.%d", i)] = 1
				}
			}
		}
		err = p.Validate()
	}
	return p, version, err
}

// Reject duplicate fields and null toggles before Go can collapse them to
// another value. The policy schema only contains nested objects and scalars.
func strictObject(d *json.Decoder) bool {
	seen := map[string]bool{}
	for d.More() {
		k, e := d.Token()
		key, ok := k.(string)
		if e != nil || !ok || seen[key] {
			return false
		}
		seen[key] = true
		v, e := d.Token()
		if e != nil || v == nil {
			return false
		}
		if v == json.Delim('{') && !strictObject(d) {
			return false
		}
		if v == json.Delim('[') {
			return false
		}
	}
	v, e := d.Token()
	return e == nil && v == json.Delim('}')
}

// WithOfferDrafts runs before serving. Keep unpriced IDs outside policy
// revisions, listings and licence verification, even on the sandbox host.
func WithOfferDrafts(h http.Handler, path string, sandbox bool) error {
	if path == "" {
		return nil
	}
	s, ok := h.(*service)
	invalid := errors.New("invalid sandbox offer drafts")
	if !ok || !sandbox || s.owner == "" {
		return invalid
	}
	f, err := os.Open(path)
	if err != nil {
		return invalid
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() {
		return invalid
	}
	raw, err := io.ReadAll(io.LimitReader(f, 8193))
	if err != nil || len(raw) > 8192 {
		return invalid
	}
	d := json.NewDecoder(bytes.NewReader(raw))
	if v, e := d.Token(); e != nil || v != json.Delim('{') || !strictObject(d) {
		return invalid
	}
	var drafts map[string]map[string]int64
	if json.Unmarshal(raw, &drafts) != nil || len(drafts) == 0 {
		return invalid
	}
	ids := map[string]plans.DraftIDs{}
	seen := map[plans.DraftIDs]bool{}
	for key, fields := range drafts {
		pair := plans.DraftIDs{Product: fields["product"], Plan: fields["plan"]}
		if len(fields) != 2 || !pair.Valid(key) || seen[pair] {
			return invalid
		}
		seen[pair] = true
		ids[key] = pair
	}
	s.drafts = ids
	return nil
}

func (s *service) policy(w http.ResponseWriter, r *http.Request, u identity, fail func(int, string)) {
	if u.AccountID == "" || u.AccountID != s.owner {
		fail(403, "Plan owner access required.")
		return
	}
	ctx := r.Context()
	unavailable := func() { fail(503, "Plan settings unavailable.") }
	current, version, err := s.snapshot(ctx, 0)
	if err != nil {
		unavailable()
		return
	}
	if r.Method == "GET" {
		rows, err := s.db.QueryContext(ctx, "SELECT version,actor,published,restored,changes FROM plan_revisions WHERE version<=? ORDER BY version DESC LIMIT 50", version)
		if err != nil {
			unavailable()
			return
		}
		defer rows.Close()
		history := []revision{}
		for rows.Next() {
			var v revision
			var raw string
			if rows.Scan(&v.Version, &v.Actor, &v.Published, &v.Restored, &raw) != nil || json.Unmarshal([]byte(raw), &v.Changes) != nil {
				unavailable()
				return
			}
			history = append(history, v)
		}
		if rows.Err() != nil {
			unavailable()
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"version": version, "current": current, "history": history, "draftIDs": s.drafts})
		return
	}
	kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 64<<10))
	d := json.NewDecoder(bytes.NewReader(raw))
	first, _ := d.Token()
	typed := json.NewDecoder(bytes.NewReader(raw))
	typed.DisallowUnknownFields()
	var e edit
	if err != nil || kind != "application/json" || first != json.Delim('{') || !strictObject(d) || typed.Decode(&e) != nil || typed.Decode(new(any)) != io.EOF || (e.Draft == nil) == (e.Restore == 0) {
		fail(400, "Supply exactly one draft or previous revision.")
		return
	}
	conflict := func() { fail(409, "The policy changed. Reload before publishing.") }
	if e.Base != version {
		conflict()
		return
	}
	if e.Restore != 0 {
		if e.Restore < 1 || e.Restore >= version {
			fail(400, "Choose an earlier version.")
			return
		}
		restored, _, err := s.snapshot(ctx, e.Restore)
		if err != nil {
			unavailable()
			return
		}
		e.Draft = &restored
	}
	if err := e.Draft.Validate(); err != nil {
		fail(422, err.Error())
		return
	}
	changes := current.Changes(*e.Draft)
	if len(changes) == 0 {
		fail(422, "No changes to publish.")
		return
	}
	if !e.Preview {
		if !e.ApplyToExisting {
			fail(422, "Confirm the change for existing subscribers.")
			return
		}
		content, _ := json.Marshal(e.Draft)
		summary, _ := json.Marshal(changes)
		// One conditional insert is the compare-and-swap, audit and publication.
		res, err := s.db.ExecContext(ctx, `INSERT INTO plan_revisions(version,actor,published,restored,changes,snapshot)
   SELECT ?,?,?,?,?,? WHERE (SELECT MAX(version) FROM plan_revisions)=?`, version+1, u.AccountID, s.now().UTC().Format(time.RFC3339), e.Restore, string(summary), string(content), version)
		if err != nil {
			unavailable()
			return
		}
		if n, err := res.RowsAffected(); err != nil || n != 1 {
			conflict()
			return
		}
		version++
	}
	_ = json.NewEncoder(w).Encode(map[string]any{"changes": changes, "version": version, "current": e.Draft})
}

func initPolicy(db *sql.DB, owner string) error {
	if owner != "" && !regexp.MustCompile("^[0-9a-f]{32}$").MatchString(owner) {
		return errors.New("invalid plan owner account ID")
	}
	if _, err := db.Exec(policySchema); err != nil {
		return err
	}
	raw, _ := json.Marshal(plans.Default())
	_, err := db.Exec("INSERT OR IGNORE INTO plan_revisions VALUES(1,'system',?,0,'[]',?)", time.Now().UTC().Format(time.RFC3339), string(raw))
	return err
}
