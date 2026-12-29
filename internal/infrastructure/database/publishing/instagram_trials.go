package publishingdb

import (
	"context"
	"database/sql"
	"errors"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
)

// InstagramTrials is an isolated, workspace-scoped rehearsal store. Its
// migration never creates a live delivery queue.
type InstagramTrials struct {
	db        *sql.DB
	workspace string
}

func OpenInstagramTrials(ctx context.Context, db *sql.DB, workspace string) (InstagramTrials, error) {
	if err := migrations.SQLiteInstagramTrial(ctx, db); err != nil {
		return InstagramTrials{}, err
	}
	return InstagramTrials{db: db, workspace: workspace}, nil
}

func (q InstagramTrials) Workspace() string { return q.workspace }

type TrialJob struct {
	ID, Subject, Approval, Phase string
	ScheduledAt, Wake            time.Time
	Content, Snapshot            []byte
	Media                        [][]byte
}

func (q InstagramTrials) Schedule(ctx context.Context, job TrialJob) error {
	tx, err := q.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	due := job.ScheduledAt.UnixMilli()
	err = changed(tx.ExecContext(ctx, `INSERT INTO instagram_trials
	(workspace,id,subject,content,scheduled,wake,approval,snapshot,phase)
	SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(
	SELECT 1 FROM instagram_trials WHERE workspace=? AND subject=? AND content=?
	AND (phase=? OR (scheduled=? AND phase NOT IN (?,?,?)))) ON CONFLICT DO NOTHING`,
		q.workspace, job.ID, job.Subject, job.Content, due, job.Wake.UnixMilli(), job.Approval, job.Snapshot, job.Phase,
		q.workspace, job.Subject, job.Content, core.Unknown, due, core.Failed, core.Cancelled, core.Held))
	if err != nil {
		return err
	}
	for i, slide := range job.Media {
		if _, err = tx.ExecContext(ctx, `INSERT INTO instagram_trial_media VALUES(?,?,?,?)`, q.workspace, job.ID, i, slide); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// Each poll loads fresh evidence for each job. Multiple workers may see
// the same ID here, but only one may advance its current state at a time.
func (q InstagramTrials) Due(ctx context.Context, at time.Time) ([]string, error) {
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

// TrialState is the durable result of a simulated observation. The
// original approval is read-only and is never replaced by a transition.
type TrialState struct {
	Snapshot                 []byte
	Approval, Phase, Receipt string
	Attempts                 int
	Wake                     *int64
}

type TrialTx struct {
	tx            *sql.Tx
	workspace, id string
}

// Begin locks a job before observing its state for an update. Reads need no
// write lock. The caller must always defer Rollback even when committing.
func (q InstagramTrials) Begin(ctx context.Context, id string, update bool) (*TrialTx, error) {
	tx, err := q.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	if update {
		if err = changed(tx.ExecContext(ctx, `UPDATE instagram_trials SET id=id
 WHERE workspace=? AND id=? AND (wake IS NOT NULL OR phase=?)`, q.workspace, id, core.Unknown)); err != nil {
			_ = tx.Rollback()
			return nil, err
		}
	}
	return &TrialTx{tx: tx, workspace: q.workspace, id: id}, nil
}

func (t *TrialTx) Rollback() error { return t.tx.Rollback() }

func (t *TrialTx) Load(ctx context.Context) (TrialState, error) {
	var state TrialState
	err := t.tx.QueryRowContext(ctx, `SELECT snapshot,approval,phase,attempts,receipt FROM instagram_trials WHERE workspace=? AND id=?`, t.workspace, t.id).Scan(&state.Snapshot, &state.Approval, &state.Phase, &state.Attempts, &state.Receipt)
	if errors.Is(err, sql.ErrNoRows) {
		return state, core.ErrMissing
	}
	return state, err
}

func (t *TrialTx) Image(ctx context.Context, slot int) ([]byte, error) {
	var jpeg []byte
	err := t.tx.QueryRowContext(ctx, `SELECT jpeg FROM instagram_trial_media WHERE workspace=? AND id=? AND slot=?`, t.workspace, t.id, slot).Scan(&jpeg)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, core.ErrMedia
	}
	return jpeg, err
}

func (t *TrialTx) Pending(ctx context.Context) (bool, error) {
	var pending bool
	err := t.tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM instagram_trials a JOIN instagram_trials b
 ON a.workspace=b.workspace AND a.subject=b.subject AND a.content=b.content
 WHERE a.workspace=? AND a.id=? AND b.phase=?)`, t.workspace, t.id, core.Unknown).Scan(&pending)
	return pending, err
}

func (t *TrialTx) ReceiptUsed(ctx context.Context, subject, receipt string) (bool, error) {
	var used bool
	err := t.tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM instagram_trials
 WHERE workspace=? AND subject=? AND receipt=?)`, t.workspace, subject, receipt).Scan(&used)
	return used, err
}

func (t *TrialTx) RemoveImage(ctx context.Context, slot int) error {
	_, err := t.tx.ExecContext(ctx, `DELETE FROM instagram_trial_media WHERE workspace=? AND id=? AND slot=?`, t.workspace, t.id, slot)
	return err
}

func (t *TrialTx) Commit(ctx context.Context, state TrialState) error {
	if err := changed(t.tx.ExecContext(ctx, `UPDATE instagram_trials SET snapshot=?,phase=?,attempts=?,receipt=?,wake=?
 WHERE workspace=? AND id=?`, state.Snapshot, state.Phase, state.Attempts, state.Receipt, state.Wake, t.workspace, t.id)); err != nil {
		return err
	}
	return t.tx.Commit()
}
