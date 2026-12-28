package publishing

import (
	"bytes"
	"database/sql"
	"path/filepath"
	"slices"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

type instagramFixtureQueue struct {
	instagramQueue
	db *sql.DB
}

func openInstagramQueue(t *testing.T, path, workspace string) instagramFixtureQueue {
	t.Helper()
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	db.SetMaxOpenConns(1)
	return trialQueue(t, db, workspace)
}

func trialQueue(t *testing.T, db *sql.DB, workspace string) instagramFixtureQueue {
	t.Helper()
	trials, err := publishingdb.OpenInstagramTrials(t.Context(), db, workspace)
	if err != nil {
		t.Fatal(err)
	}
	return instagramFixtureQueue{instagramQueue{trials: trials}, db}
}

func scheduleInstagram(t *testing.T, q instagramFixtureQueue, p instagramPost, e instagramEvidence) instagramEvidence {
	t.Helper()
	m, err := prepareInstagramPost(p)
	if err != nil {
		t.Fatal(err)
	}
	e.Fingerprint = m.fingerprint()
	if err = q.schedule(t.Context(), p, e.ApprovedAt, e); err != nil {
		t.Fatal(err)
	}
	return e
}

func checkInstagram(t *testing.T, q instagramFixtureQueue, id, phase string, media, attempts int, receipt string) {
	t.Helper()
	var actual, got string
	var rows, count int
	err := q.db.QueryRow(`SELECT phase,attempts,receipt,
	(SELECT COUNT(*) FROM instagram_trial_media m WHERE m.id=j.id AND m.workspace=j.workspace)
	FROM instagram_trials j WHERE workspace=? AND id=?`, q.trials.Workspace(), id).Scan(&actual, &count, &got, &rows)
	if err != nil || actual != phase || rows != media || count != attempts || got != receipt {
		t.Fatalf("expected %s media=%d attempts=%d receipt=%q, got %s media=%d attempts=%d receipt=%q, err=%v", phase, media, attempts, receipt, actual, rows, count, got, err)
	}
}

func TestInstagramSQLiteRestartsAndScopedStaging(t *testing.T) {
	ctx := t.Context()
	p, e := instagramFixture(t)
	_, _, v := instagramRun(t)
	path := filepath.Join(t.TempDir(), "trial.sqlite")
	q := openInstagramQueue(t, path, p.Workspace)
	reopen := func() {
		t.Helper()
		if err := q.db.Close(); err != nil {
			t.Fatal(err)
		}
		q = openInstagramQueue(t, path, p.Workspace)
	}
	due := p.ScheduledAt
	e = scheduleInstagram(t, q, p, e)
	if err := q.schedule(ctx, p, e.ApprovedAt, e); err != core.ErrConflict {
		t.Fatal("duplicate job", err)
	}
	checkDue := func(at time.Time, want ...string) {
		t.Helper()
		ids, err := q.due(ctx, at)
		if err != nil || !slices.Equal(ids, want) {
			t.Fatalf("at %v got %v want %v err=%v", at, ids, want, err)
		}
	}
	step := func(offset time.Duration) {
		t.Helper()
		at := due.Add(offset)
		checkDue(at, p.ID)
		if err := q.tick(ctx, p.ID, at, e, v); err != nil {
			t.Fatal(err)
		}
		reopen()
	}
	checkDue(due.Add(-11 * time.Minute))
	if _, err := q.staged(ctx, p.ID, 0, due.Add(-11*time.Minute), e); err != core.ErrAccess {
		t.Fatal("early grant", err)
	}
	first := bytes.Clone(p.Slides[0].JPEG)
	p.Slides[0].JPEG[0] = 0
	reopen()
	step(-10 * time.Minute)
	checkInstagram(t, q, p.ID, instagramChildren, 2, 0, "")
	at := due.Add(-9 * time.Minute)
	got, err := q.staged(ctx, p.ID, 0, at, e)
	if err != nil || !bytes.Equal(first, got) {
		t.Fatal("frozen media missing", err)
	}
	other := trialQueue(t, q.db, "another")
	if ids, err := other.due(ctx, at); err != nil || len(ids) != 0 {
		t.Fatal("foreign jobs", ids, err)
	}
	if _, err := other.staged(ctx, p.ID, 0, at, e); err != core.ErrMissing {
		t.Fatal("foreign media", err)
	}
	if err := other.cancel(ctx, p.ID); err != core.ErrConflict {
		t.Fatal("foreign cancellation", err)
	}
	v.Children[1] = "IN_PROGRESS"
	step(-9 * time.Minute)
	checkInstagram(t, q, p.ID, instagramChildren, 1, 0, "")
	if _, err := q.staged(ctx, p.ID, 0, at, e); err != core.ErrAccess {
		t.Fatal("finished slide remained visible", err)
	}
	if _, err := q.staged(ctx, p.ID, 1, at, e); err != nil {
		t.Fatal(err)
	}
	checkDue(at.Add(59 * time.Second))
	v.Children[1] = "FINISHED"
	step(-8 * time.Minute)
	checkInstagram(t, q, p.ID, instagramParent, 0, 0, "")
	step(-7 * time.Minute)
	checkInstagram(t, q, p.ID, instagramReady, 0, 0, "")
	checkDue(due.Add(-time.Millisecond))
	// Two workers discover the same due ID before either acts.
	results := make(chan error, 2)
	for range 2 {
		go func() { results <- q.tick(ctx, p.ID, due, e, v) }()
	}
	a, b := <-results, <-results
	if !(a == nil && b == core.ErrConflict || a == core.ErrConflict && b == nil) {
		t.Fatal("claim", a, b)
	}
	reopen()
	checkDue(due.Add(time.Hour))
	checkInstagram(t, q, p.ID, instagramVerified, 0, 1, v.PostID)
	if err := q.cancel(ctx, p.ID); err != core.ErrConflict {
		t.Fatal("altered completed trial", err)
	}
	var live int
	if err := q.db.QueryRow("SELECT COUNT(*) FROM sqlite_master WHERE name='deliveries'").Scan(&live); err != nil || live != 0 {
		t.Fatal("fixture touched production queue", err)
	}
}

func TestInstagramSQLiteUncertainReceiptAndLookup(t *testing.T) {
	ctx := t.Context()
	p, e := instagramFixture(t)
	_, _, v := instagramRun(t)
	path := filepath.Join(t.TempDir(), "trial.sqlite")
	q := openInstagramQueue(t, path, p.Workspace)
	scheduleInstagram(t, q, p, e)
	other := p
	other.ID = "later"
	other.ScheduledAt = p.ScheduledAt.Add(3 * time.Minute)
	later := scheduleInstagram(t, q, other, e)
	due := p.ScheduledAt
	for _, offset := range []int{-3, -2, -1} {
		if err := q.tick(ctx, p.ID, due.Add(time.Duration(offset)*time.Minute), e, v); err != nil {
			t.Fatal(err)
		}
	}
	if err := q.tick(ctx, p.ID, due, e, instagramObservation{}); err != core.ErrPending {
		t.Fatal(err)
	}
	q.db.Close()
	q = openInstagramQueue(t, path, p.Workspace)
	checkInstagram(t, q, p.ID, core.Unknown, 0, 1, "")
	if err := q.tick(ctx, p.ID, due, e, v); err != core.ErrConflict {
		t.Fatal("repeated attempt", err)
	}
	if err := q.cancel(ctx, p.ID); err != core.ErrConflict {
		t.Fatal("lost uncertain result", err)
	}
	if err := q.tick(ctx, other.ID, other.ScheduledAt, later, v); err != core.ErrPending {
		t.Fatal("existing twin attempted", err)
	}
	checkInstagram(t, q, other.ID, core.Held, 0, 0, "")
	other.ID = "replacement"
	m, _ := prepareInstagramPost(other)
	later.Fingerprint = m.fingerprint()
	if err := q.schedule(ctx, other, due, later); err != core.ErrConflict {
		t.Fatal("relabelled retry", err)
	}
	at := due.Add(5 * time.Minute)
	v.Lookup.At = at
	if err := q.review(ctx, p.ID, at, e, v); err != core.ErrPending {
		t.Fatal("wrong instant", err)
	}
	v.Lookup.At = due
	if err := q.review(ctx, p.ID, at, e, v); err != nil {
		t.Fatal(err)
	}
	checkInstagram(t, q, p.ID, instagramVerified, 0, 1, v.PostID)
	if err := q.review(ctx, p.ID, at, e, v); err != core.ErrConflict {
		t.Fatal("reused review", err)
	}
	// A later approved occurrence cannot take credit for an earlier receipt.
	later = scheduleInstagram(t, q, other, e)
	v.Lookup.At = other.ScheduledAt
	for _, offset := range []int{-2, -1} {
		if err := q.tick(ctx, other.ID, other.ScheduledAt.Add(time.Duration(offset)*time.Minute), later, v); err != nil {
			t.Fatal(err)
		}
	}
	if err := q.tick(ctx, other.ID, other.ScheduledAt, later, v); err != core.ErrPending {
		t.Fatal("duplicate receipt", err)
	}
	checkInstagram(t, q, other.ID, core.Unknown, 0, 1, "")
}

func TestInstagramSQLitePrivateCleanup(t *testing.T) {
	for _, fault := range []string{"cancel", "revoke", "expired", "corrupt", "failed", "approval", "grant"} {
		t.Run(fault, func(t *testing.T) {
			ctx := t.Context()
			p, e := instagramFixture(t)
			q := openInstagramQueue(t, filepath.Join(t.TempDir(), "trial.sqlite"), p.Workspace)
			e = scheduleInstagram(t, q, p, e)
			at := p.ScheduledAt.Add(-4 * time.Minute)
			if err := q.tick(ctx, p.ID, at, e, instagramObservation{}); err != nil {
				t.Fatal(err)
			}
			at = at.Add(time.Minute)
			want, phase := core.ErrConsent, core.Held
			v := instagramObservation{Children: []string{"FINISHED", "FINISHED"}}
			switch fault {
			case "cancel":
				if err := q.cancel(ctx, p.ID); err != nil {
					t.Fatal(err)
				}
				checkInstagram(t, q, p.ID, core.Cancelled, 0, 0, "")
				return
			case "revoke":
				e.TemporaryAccess = false
			case "expired":
				at = at.Add(instagramWindow)
				want = core.ErrTime
			case "corrupt":
				if _, err := q.db.Exec("UPDATE instagram_trial_media SET jpeg=x'1234' WHERE slot=0"); err != nil {
					t.Fatal(err)
				}
				want = core.ErrMedia
			case "failed":
				v.Children[1] = "ERROR"
				want, phase = core.ErrMedia, core.Failed
			case "approval":
				e.Approver = "Different"
				want = core.ErrApproval
			case "grant":
				e.Grant.Approved = false
				want = core.ErrGrant
			}
			if _, err := q.staged(ctx, p.ID, 0, at, e); fault != "failed" && err == nil {
				t.Fatal("read should fail")
			}
			if err := q.tick(ctx, p.ID, at, e, v); err != want {
				t.Fatalf("want %v got %v", want, err)
			}
			checkInstagram(t, q, p.ID, phase, 0, 0, "")
			if ids, err := q.due(ctx, at.Add(time.Hour)); err != nil || len(ids) != 0 {
				t.Fatal(ids, err)
			}
		})
	}
}

// The database can commit the simulated attempt while the separate receipt
// transaction fails. Restarting must preserve that ambiguity, never post again.
func TestInstagramSQLiteInterruptedReceipt(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "trial.sqlite")
	p, e := instagramFixture(t)
	_, _, v := instagramRun(t)
	q := openInstagramQueue(t, path, p.Workspace)
	scheduleInstagram(t, q, p, e)
	due := p.ScheduledAt
	for _, offset := range []int{-3, -2, -1} {
		if err := q.tick(ctx, p.ID, due.Add(time.Duration(offset)*time.Minute), e, v); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := q.db.Exec(`CREATE TEMP TRIGGER interrupt_verification BEFORE UPDATE OF receipt ON instagram_trials
	WHEN NEW.receipt<>'' BEGIN SELECT RAISE(ABORT,'interrupted verification'); END`); err != nil {
		t.Fatal(err)
	}
	if err := q.tick(ctx, p.ID, due, e, v); err == nil {
		t.Fatal("receipt update unexpectedly succeeded")
	}
	q.db.Close()
	q = openInstagramQueue(t, path, p.Workspace)
	checkInstagram(t, q, p.ID, core.Unknown, 0, 1, "")
	if err := q.tick(ctx, p.ID, due, e, v); err != core.ErrConflict {
		t.Fatal("interrupted job repeated", err)
	}
	wrong := *v.Lookup
	wrong.ID = "9902"
	if err := q.review(ctx, p.ID, due, e, instagramObservation{PostID: wrong.ID, Lookup: &wrong}); err != core.ErrPending {
		t.Fatal("accepted different receipt after restart", err)
	}
	checkInstagram(t, q, p.ID, core.Unknown, 0, 1, "")
	if err := q.review(ctx, p.ID, due.Add(time.Minute), e, v); err != nil {
		t.Fatal(err)
	}
	checkInstagram(t, q, p.ID, instagramVerified, 0, 1, v.PostID)
}
