package publishing

// Private SQLite rehearsal adapter. Only the fixture runner constructs this
// queue. Never register it as a publisher or write to the deliveries table.
import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

type instagramQueue struct {
	db        *sql.DB
	workspace string
}

// Persist the approval and polling state, never the current grant, quota,
// token or a URL. Those permissions must be supplied again after a restart.
type instagramCheckpoint struct {
	Manifest              instagramManifest
	Approver, Candidate   string
	ApprovedAt, ConsentAt time.Time
	Last, Deadline, Next  time.Time
	Temporary             map[int][32]byte
}

func (c instagramCheckpoint) matches(e instagramEvidence) bool {
	return c.Approver == e.Approver && c.ApprovedAt.Equal(e.ApprovedAt) && c.ConsentAt.Equal(e.ConsentAt)
}

func (q instagramQueue) init(ctx context.Context) error {
	_, err := q.db.ExecContext(ctx, `
CREATE TABLE IF NOT EXISTS instagram_trials(
 workspace TEXT NOT NULL, id TEXT NOT NULL, subject TEXT NOT NULL,
 content BLOB NOT NULL, scheduled INTEGER NOT NULL, wake INTEGER,
 approval TEXT NOT NULL, snapshot BLOB NOT NULL, phase TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts IN (0,1)),
 receipt TEXT NOT NULL DEFAULT '', PRIMARY KEY(workspace,id));
CREATE INDEX IF NOT EXISTS instagram_trial_due ON instagram_trials(workspace,wake);
CREATE UNIQUE INDEX IF NOT EXISTS instagram_trial_receipt ON instagram_trials(workspace,subject,receipt)
 WHERE receipt<>'';
CREATE TABLE IF NOT EXISTS instagram_trial_media(
 workspace TEXT NOT NULL, id TEXT NOT NULL, slot INTEGER NOT NULL, jpeg BLOB NOT NULL,
 PRIMARY KEY(workspace,id,slot));`)
	return err
}

func (q instagramQueue) schedule(ctx context.Context, p instagramPost, at time.Time, e instagramEvidence) error {
	if p.Workspace != q.workspace {
		return core.ErrAccess
	}
	r, err := newInstagramRehearsal(p, at, e)
	if err != nil {
		return err
	}
	m := r.manifest
	data, err := json.Marshal(instagramCheckpoint{Manifest: m, Approver: e.Approver, ApprovedAt: e.ApprovedAt, ConsentAt: e.ConsentAt, Last: at})
	if err != nil {
		return core.ErrInvalid
	}
	// Re-labelling a job or source page cannot silently retry an uncertain
	// send. The independent approval still binds every field of the job.
	h := sha256.New()
	for _, img := range m.Images {
		h.Write(img.Digest[:])
	}
	h.Write([]byte(m.Caption))
	content := h.Sum(nil)
	tx, err := q.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	due := m.ScheduledAt.UnixMilli()
	err = changed(tx.ExecContext(ctx, `INSERT INTO instagram_trials
	(workspace,id,subject,content,scheduled,wake,approval,snapshot,phase)
	SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(
	SELECT 1 FROM instagram_trials WHERE workspace=? AND subject=? AND content=?
	AND (phase=? OR (scheduled=? AND phase NOT IN (?,?,?)))) ON CONFLICT DO NOTHING`,
		q.workspace, m.ID, m.Subject, content, due, m.ScheduledAt.Add(-2*instagramWindow).UnixMilli(), e.Fingerprint, data, r.phase,
		q.workspace, m.Subject, content, core.Unknown, due, core.Failed, core.Cancelled, core.Held))
	if err != nil {
		return err
	}
	for i, slide := range p.Slides {
		if _, err = tx.ExecContext(ctx, `INSERT INTO instagram_trial_media VALUES(?,?,?,?)`, q.workspace, m.ID, i, slide.JPEG); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// Each poll loads fresh evidence for each job. Multiple workers may see
// the same ID here, but only one may advance its current state at a time.
func (q instagramQueue) due(ctx context.Context, at time.Time) ([]string, error) {
	rows, err := q.db.QueryContext(ctx, `SELECT id FROM instagram_trials WHERE workspace=? AND wake<=? ORDER BY wake,id LIMIT 100`, q.workspace, at.UnixMilli())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err = rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

func (q instagramQueue) load(ctx context.Context, tx *sql.Tx, id string) (instagramCheckpoint, *instagramRehearsal, error) {
	var c instagramCheckpoint
	var snapshot []byte
	var approval string
	r := new(instagramRehearsal)
	err := tx.QueryRowContext(ctx, `SELECT snapshot,approval,phase,attempts,receipt FROM instagram_trials WHERE workspace=? AND id=?`, q.workspace, id).Scan(&snapshot, &approval, &r.phase, &r.attempts, &r.receipt)
	if errors.Is(err, sql.ErrNoRows) {
		return c, nil, core.ErrMissing
	}
	if err != nil {
		return c, nil, err
	}
	if json.Unmarshal(snapshot, &c) != nil || c.Manifest.Workspace != q.workspace || c.Manifest.ID != id || approval == "" || c.Manifest.fingerprint() != approval {
		return c, nil, core.ErrApproval
	}
	r.manifest, r.last, r.deadline, r.next, r.temporary = c.Manifest, c.Last, c.Deadline, c.Next, c.Temporary
	return c, r, nil
}

func (q instagramQueue) image(ctx context.Context, tx *sql.Tx, m instagramManifest, slot int) ([]byte, error) {
	var jpeg []byte
	err := tx.QueryRowContext(ctx, `SELECT jpeg FROM instagram_trial_media WHERE workspace=? AND id=? AND slot=?`, q.workspace, m.ID, slot).Scan(&jpeg)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, core.ErrMedia
	}
	if err != nil {
		return nil, err
	}
	img := m.Images[slot]
	if len(jpeg) != img.Bytes || sha256.Sum256(jpeg) != img.Digest {
		return nil, core.ErrMedia
	}
	return jpeg, nil
}

// Temporary private reads never issue a URL. Expiry is enforced even while
// the worker is stopped. The next transition purges any expired media rows.
func (q instagramQueue) staged(ctx context.Context, id string, slot int, at time.Time, e instagramEvidence) ([]byte, error) {
	tx, err := q.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	c, r, err := q.load(ctx, tx, id)
	if err != nil {
		return nil, err
	}
	if slot < 0 || slot >= len(c.Manifest.Images) || !c.matches(e) || !r.accessible(slot, at) ||
		at.After(c.Manifest.ScheduledAt.Add(core.LateLimit)) || r.temporary[slot] != c.Manifest.Images[slot].Digest {
		return nil, core.ErrAccess
	}
	if err = c.Manifest.check(at, e); err != nil {
		return nil, err
	}
	return q.image(ctx, tx, c.Manifest, slot)
}

func (q instagramQueue) tick(ctx context.Context, id string, at time.Time, e instagramEvidence, v instagramObservation) error {
	if e.Workspace != q.workspace {
		return core.ErrAccess
	}
	var attempted bool
	out := q.update(ctx, id, func(tx *sql.Tx, c *instagramCheckpoint, r *instagramRehearsal) error {
		if r.phase == core.Unknown {
			return core.ErrConflict
		}
		if !c.matches(e) {
			return r.stop(core.Held, core.ErrApproval)
		}
		if err := c.Manifest.check(at, e); err != nil {
			return r.stop(core.Held, err)
		}
		if !at.Before(c.Manifest.ScheduledAt) {
			var pending bool
			err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM instagram_trials a JOIN instagram_trials b
			ON a.workspace=b.workspace AND a.subject=b.subject AND a.content=b.content
			WHERE a.workspace=? AND a.id=? AND b.phase=?)`, q.workspace, id, core.Unknown).Scan(&pending)
			if err != nil {
				return err
			}
			if pending {
				return r.stop(core.Held, core.ErrPending)
			}
		}
		if r.phase == instagramChildren || (r.phase == core.Queued && !at.Before(c.Manifest.ScheduledAt.Add(-2*instagramWindow))) {
			for i, img := range c.Manifest.Images {
				if r.phase == instagramChildren {
					digest, ok := r.temporary[i]
					if !ok {
						continue
					}
					if digest != img.Digest {
						return r.stop(core.Held, core.ErrMedia)
					}
				}
				if _, err := q.image(ctx, tx, c.Manifest, i); err != nil {
					if err == core.ErrMedia {
						return r.stop(core.Held, err)
					}
					return err
				}
			}
		}
		// Save the attempt as uncertain before consuming a separate lookup.
		// A crash between commits can resume only through review.
		observed := v
		observed.Lookup = nil
		err := r.tick(ctx, at, e, observed)
		attempted = r.attempts == 1
		if attempted && instagramNumber.MatchString(v.PostID) {
			c.Candidate = v.PostID
		}
		return err
	})
	if attempted && out == core.ErrPending && v.Lookup != nil {
		return q.review(ctx, id, at, e, v)
	}
	return out
}

// Reconciliation is read-only at the simulated provider. An incomplete or
// mismatched lookup cannot create a second attempt or unlock rescheduling.
func (q instagramQueue) review(ctx context.Context, id string, at time.Time, e instagramEvidence, v instagramObservation) error {
	return q.update(ctx, id, func(_ *sql.Tx, c *instagramCheckpoint, r *instagramRehearsal) error {
		if r.phase != core.Unknown || r.attempts != 1 || !c.matches(e) || at.Before(r.last) {
			return core.ErrConflict
		}
		if err := r.manifest.check(at, e); err != nil {
			return err
		}
		if c.Candidate != "" && v.PostID != c.Candidate {
			return core.ErrPending
		}
		return r.verify(r.last, v)
	})
}

func (q instagramQueue) cancel(ctx context.Context, id string) error {
	return q.update(ctx, id, func(_ *sql.Tx, _ *instagramCheckpoint, r *instagramRehearsal) error {
		if r.phase == core.Unknown {
			return core.ErrConflict
		}
		return r.stop(core.Cancelled, nil)
	})
}

// Commit the simulated observation, remaining staging permissions, cleanup
// and next wake-up together. Operational errors roll back. A decision to hold
// or fail a job is durable even though the caller receives a domain error.
func (q instagramQueue) update(ctx context.Context, id string, apply func(*sql.Tx, *instagramCheckpoint, *instagramRehearsal) error) error {
	tx, err := q.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// Acquire the SQLite writer lock before reading the state.
	if err = changed(tx.ExecContext(ctx, `UPDATE instagram_trials SET id=id
	WHERE workspace=? AND id=? AND (wake IS NOT NULL OR phase=?)`, q.workspace, id, core.Unknown)); err != nil {
		return err
	}
	c, r, err := q.load(ctx, tx, id)
	if err != nil {
		return err
	}
	before := r.phase
	out := apply(tx, &c, r)
	if out != nil && r.phase == before {
		return out
	}
	var wake any
	switch r.phase {
	case core.Queued:
		wake = r.manifest.ScheduledAt.Add(-2 * instagramWindow).UnixMilli()
	case instagramChildren, instagramParent:
		next := r.next
		if next.After(r.deadline) {
			next = r.deadline
		}
		wake = next.UnixMilli()
	case instagramReady:
		wake = r.manifest.ScheduledAt.UnixMilli()
	case instagramVerified:
		var used bool
		err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM instagram_trials
		WHERE workspace=? AND subject=? AND receipt=?)`, q.workspace, r.manifest.Subject, r.receipt).Scan(&used)
		if err != nil {
			return err
		}
		if used {
			r.receipt = ""
			out = r.stop(core.Unknown, core.ErrPending)
		}
	}
	if r.phase != core.Queued {
		for i := range c.Manifest.Images {
			if _, ok := r.temporary[i]; ok {
				continue
			}
			if _, err = tx.ExecContext(ctx, `DELETE FROM instagram_trial_media WHERE workspace=? AND id=? AND slot=?`, q.workspace, id, i); err != nil {
				return err
			}
		}
	}
	c.Last, c.Deadline, c.Next, c.Temporary = r.last, r.deadline, r.next, r.temporary
	data, err := json.Marshal(c)
	if err != nil {
		return err
	}
	if err = changed(tx.ExecContext(ctx, `UPDATE instagram_trials SET snapshot=?,phase=?,attempts=?,receipt=?,wake=?
	WHERE workspace=? AND id=?`, data, r.phase, r.attempts, r.receipt, wake, q.workspace, id)); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return out
}
