package publishing

// Private SQLite rehearsal adapter. Only the fixture runner constructs this
// queue. Never register it as a publisher or write to the deliveries table.
import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

type instagramQueue struct {
	trials publishingdb.InstagramTrials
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

func (q instagramQueue) schedule(ctx context.Context, p instagramPost, at time.Time, e instagramEvidence) error {
	if p.Workspace != q.trials.Workspace() {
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
	media := make([][]byte, len(p.Slides))
	for i, slide := range p.Slides {
		media[i] = slide.JPEG
	}
	return q.trials.Schedule(ctx, publishingdb.TrialJob{
		ID: m.ID, Subject: m.Subject, Content: content, ScheduledAt: m.ScheduledAt,
		Wake: m.ScheduledAt.Add(-2 * instagramWindow), Approval: e.Fingerprint,
		Snapshot: data, Phase: r.phase, Media: media,
	})
}

func (q instagramQueue) due(ctx context.Context, at time.Time) ([]string, error) {
	return q.trials.Due(ctx, at)
}

func (q instagramQueue) load(ctx context.Context, tx *publishingdb.TrialTx, id string) (instagramCheckpoint, *instagramRehearsal, error) {
	var c instagramCheckpoint
	state, err := tx.Load(ctx)
	if err != nil {
		return c, nil, err
	}
	snapshot, approval := state.Snapshot, state.Approval
	r := &instagramRehearsal{phase: state.Phase, attempts: state.Attempts, receipt: state.Receipt}
	if json.Unmarshal(snapshot, &c) != nil || c.Manifest.Workspace != q.trials.Workspace() || c.Manifest.ID != id || approval == "" || c.Manifest.fingerprint() != approval {
		return c, nil, core.ErrApproval
	}
	r.manifest, r.last, r.deadline, r.next, r.temporary = c.Manifest, c.Last, c.Deadline, c.Next, c.Temporary
	return c, r, nil
}

func (q instagramQueue) image(ctx context.Context, tx *publishingdb.TrialTx, m instagramManifest, slot int) ([]byte, error) {
	jpeg, err := tx.Image(ctx, slot)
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
	tx, err := q.trials.Begin(ctx, id, false)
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
	if e.Workspace != q.trials.Workspace() {
		return core.ErrAccess
	}
	var attempted bool
	out := q.update(ctx, id, func(tx *publishingdb.TrialTx, c *instagramCheckpoint, r *instagramRehearsal) error {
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
			pending, err := tx.Pending(ctx)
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
	return q.update(ctx, id, func(_ *publishingdb.TrialTx, c *instagramCheckpoint, r *instagramRehearsal) error {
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
	return q.update(ctx, id, func(_ *publishingdb.TrialTx, _ *instagramCheckpoint, r *instagramRehearsal) error {
		if r.phase == core.Unknown {
			return core.ErrConflict
		}
		return r.stop(core.Cancelled, nil)
	})
}

// Commit the simulated observation, remaining staging permissions, cleanup
// and next wake-up together. Operational errors roll back. A decision to hold
// or fail a job is durable even though the caller receives a domain error.
func (q instagramQueue) update(ctx context.Context, id string, apply func(*publishingdb.TrialTx, *instagramCheckpoint, *instagramRehearsal) error) error {
	tx, err := q.trials.Begin(ctx, id, true)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	c, r, err := q.load(ctx, tx, id)
	if err != nil {
		return err
	}
	before := r.phase
	out := apply(tx, &c, r)
	if out != nil && r.phase == before {
		return out
	}
	var wake *int64
	switch r.phase {
	case core.Queued:
		wake = new(r.manifest.ScheduledAt.Add(-2 * instagramWindow).UnixMilli())
	case instagramChildren, instagramParent:
		next := r.next
		if next.After(r.deadline) {
			next = r.deadline
		}
		wake = new(next.UnixMilli())
	case instagramReady:
		wake = new(r.manifest.ScheduledAt.UnixMilli())
	case instagramVerified:
		used, err := tx.ReceiptUsed(ctx, r.manifest.Subject, r.receipt)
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
			if err = tx.RemoveImage(ctx, i); err != nil {
				return err
			}
		}
	}
	c.Last, c.Deadline, c.Next, c.Temporary = r.last, r.deadline, r.next, r.temporary
	data, err := json.Marshal(c)
	if err != nil {
		return err
	}
	if err = tx.Commit(ctx, publishingdb.TrialState{Snapshot: data, Phase: r.phase, Attempts: r.attempts, Receipt: r.receipt, Wake: wake}); err != nil {
		return err
	}
	return out
}
