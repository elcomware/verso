package publishing

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

const threadTable = `
CREATE TABLE IF NOT EXISTS delivery_notes (
 delivery TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL,
 PRIMARY KEY(delivery,id)
);`

func registerThreads(mux *http.ServeMux, q core.Queue) {
	mux.HandleFunc("GET /api/deliveries/{id}/comments", func(w http.ResponseWriter, r *http.Request) {
		thread, err := q.Store.Thread(r.Context(), r.PathValue("id"))
		reply(w, thread, err)
	})
	mux.HandleFunc("POST /api/deliveries/{id}/comments", func(w http.ResponseWriter, r *http.Request) {
		var n core.NoteInput
		if !jsonBody(w, r, 8192, &n) {
			reply(w, nil, core.ErrApproval)
			return
		}
		thread, err := q.Comment(r.Context(), r.PathValue("id"), n)
		reply(w, thread, err)
	})
}

// Read the current review state and its history together. The original
// project may have moved on or been removed since a note was written.
func (s store) Thread(ctx context.Context, id string) (core.ReviewThread, error) {
	var thread core.ReviewThread
	rows, err := s.db.QueryContext(ctx, `SELECT d.status,json_extract(a.body,'$.fingerprint'),json_extract(a.body,'$.revision'),n.body
 FROM deliveries d JOIN delivery_approvals a ON d.id=a.delivery
 LEFT JOIN delivery_notes n ON n.delivery=d.id WHERE d.id=? ORDER BY n.rowid`, id)
	if err != nil {
		return thread, err
	}
	defer rows.Close()
	thread.Notes = []core.DeliveryNote{}
	for rows.Next() {
		var body sql.NullString
		if err := rows.Scan(&thread.Status, &thread.Fingerprint, &thread.Revision, &body); err != nil {
			return thread, err
		}
		thread.Delivery = id
		if body.Valid {
			var n core.DeliveryNote
			if err := json.Unmarshal([]byte(body.String), &n); err != nil {
				return thread, err
			}
			thread.Notes = append(thread.Notes, n)
		}
	}
	if err := rows.Err(); err != nil {
		return thread, err
	}
	if thread.Delivery == "" {
		return thread, core.ErrMissing
	}
	// Let a jobs-only reviewer address the displayed page without sending
	// the source project, its other pages or their individual durations.
	if thread.Status == core.Awaiting {
		var start int
		err = s.db.QueryRowContext(ctx, `SELECT CAST(COALESCE(SUM(ROUND(json_extract(prev.value,'$.duration')*1000)),0) AS INTEGER)
 FROM deliveries d JOIN delivery_approvals a ON a.delivery=d.id JOIN projects p ON p.id=a.project_id
 JOIN json_each(CAST(p.document AS TEXT),'$.pages') page ON json_extract(page.value,'$.id')=json_extract(a.body,'$.pageId')
 LEFT JOIN json_each(CAST(p.document AS TEXT),'$.pages') prev ON prev.key<page.key
 WHERE d.id=? AND d.status='awaiting' AND a.approved_at IS NULL AND a.invalidated IS NULL
 AND json_extract(a.body,'$.revision')=p.revision AND json_extract(a.body,'$.fingerprint')=?
 GROUP BY page.key`, id, thread.Fingerprint).Scan(&start)
		if err == nil {
			thread.StartMs = &start
		} else if !errors.Is(err, sql.ErrNoRows) {
			return thread, err
		}
	}
	return thread, nil
}

// Match the timestamp against the stored campaign inside one transaction.
// Each page's duration is validated by the project service in tenths of a
// second. Page numbers and offsets are calculated here, never client supplied.
func (s store) AddNote(ctx context.Context, id string, n core.NoteInput, now time.Time) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var raw []byte
	err = tx.QueryRowContext(ctx, `SELECT p.document FROM deliveries d
 JOIN delivery_approvals a ON a.delivery=d.id JOIN projects p ON p.id=a.project_id
 WHERE d.id=? AND d.status='awaiting' AND a.approved_at IS NULL AND a.invalidated IS NULL
 AND json_extract(a.body,'$.fingerprint')=? AND json_extract(a.body,'$.revision')=p.revision`, id, n.Fingerprint).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return core.ErrConflict
	}
	if err != nil {
		return err
	}
	var campaign struct {
		Pages []struct {
			ID       string
			Duration float64
		}
	}
	if err := json.Unmarshal(raw, &campaign); err != nil {
		return err
	}
	start := 0
	note := core.DeliveryNote{NoteInput: n, CreatedAt: now}
	for i, page := range campaign.Pages {
		end := start + int(page.Duration*1000+0.5)
		if *n.AtMs < end {
			if page.ID != n.PageID {
				return core.ErrApproval
			}
			note.PageNumber, note.OffsetMs = i+1, *n.AtMs-start
			break
		}
		start = end
	}
	if note.PageNumber == 0 {
		return core.ErrApproval
	}
	body, err := json.Marshal(note)
	if err != nil {
		return err
	}
	// A lost HTTP response can be retried with the same ID, never changing
	// the original text, authoring language, timing or order.
	_, err = tx.ExecContext(ctx, `INSERT INTO delivery_notes(delivery,id,body)
 SELECT ?,?,? WHERE (SELECT count(*) FROM delivery_notes WHERE delivery=?)<100
 ON CONFLICT DO NOTHING`, id, n.ID, string(body), id)
	if err != nil {
		return err
	}
	var saved string
	err = tx.QueryRowContext(ctx, `SELECT body FROM delivery_notes WHERE delivery=? AND id=?`, id, n.ID).Scan(&saved)
	if errors.Is(err, sql.ErrNoRows) {
		return core.ErrConflict
	}
	if err != nil {
		return err
	}
	var previous core.DeliveryNote
	if err := json.Unmarshal([]byte(saved), &previous); err != nil {
		return err
	}
	note.CreatedAt = previous.CreatedAt
	expected, err := json.Marshal(note)
	if err != nil {
		return err
	}
	if string(expected) != saved {
		return core.ErrConflict
	}
	return tx.Commit()
}
