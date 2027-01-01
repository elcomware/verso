// Package editorial implements transactional document persistence in SQLite.
package editorial

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"github.com/elcomware/verso/internal/domain/articles"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	"github.com/elcomware/verso/internal/ports/editorial"
)

var corrupt = errors.New("unreadable article record")

type Store struct{ db *sql.DB }
type transaction struct{ tx *sql.Tx }

func Open(db *sql.DB) (*Store, error) {
	if _, err := db.Exec(migrations.Articles); err != nil {
		return nil, err
	}
	return &Store{db}, nil
}

// InsertNewDraft derives the same native revision-one draft inside the
// caller's transaction. Plan and workspace authority remain caller-owned.
func InsertNewDraft(ctx context.Context, tx *sql.Tx, a articles.Article, now time.Time) error {
	if a.Revision != 0 {
		return articles.ErrConflict
	}
	next, err := (articles.Article{}).Revise("save", articles.Decision{Revision: 0}, a, now)
	if err != nil {
		return err
	}
	return (transaction{tx}).Save(ctx, next, now)
}

// LoadInTransaction provides canonical saved editorial content to a
// read-only compound projection. The caller applies workspace/role scope.
func LoadInTransaction(ctx context.Context, tx *sql.Tx, id string) (articles.Article, error) {
	return load(ctx, tx, id)
}
func (s *Store) Load(ctx context.Context, id string) (articles.Article, error) {
	return load(ctx, s.db, id)
}
func (t transaction) Load(ctx context.Context, id string) (articles.Article, error) {
	return load(ctx, t.tx, id)
}
func (s *Store) Write(ctx context.Context, fn func(editorial.Transaction) error) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = fn(transaction{tx}); err != nil {
		return err
	}
	return tx.Commit()
}

func (t transaction) CountOtherQueued(ctx context.Context, id string) (int, error) {
	var count int
	err := t.tx.QueryRowContext(ctx, "SELECT count(*) FROM articles WHERE status IN ('awaiting','queued') AND id<>?", id).Scan(&count)
	return count, err
}

func (s *Store) Due(ctx context.Context, now time.Time) (int, error) {
	var n int
	err := s.db.QueryRowContext(ctx, "SELECT count(*) FROM articles WHERE status='queued' AND scheduled_ms<=?", now.UnixMilli()).Scan(&n)
	return n, err
}

func (s *Store) List(ctx context.Context) ([]articles.Summary, error) {
	rows, err := s.db.QueryContext(ctx, "SELECT summary FROM articles WHERE status!='deleted' ORDER BY updated_ms DESC,id")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []articles.Summary{}
	for rows.Next() {
		var meta []byte
		var s articles.Summary
		if rows.Scan(&meta) != nil || json.Unmarshal(meta, &s) != nil {
			return nil, corrupt
		}
		// A list preview must not transfer full resolution private photos.
		// The complete artwork is loaded on opening the saved revision.
		if s.Layout != nil && s.Layout.Cover != nil {
			c := s.Layout.Cover
			c.FrontPhoto = ""
			c.FrontPhotoShade = nil
			visible := make([]articles.CoverElement, 0, len(c.Elements))
			for _, e := range c.Elements {
				if e.Kind != "photo" {
					visible = append(visible, e)
				}
			}
			c.Elements = visible
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

type reader interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

// The saved summary JSON can keep private editorial metadata without exposing
// it in the list API, which unmarshals only articles.Summary. Legacy rows read unchanged.
type storedSummary struct {
	articles.Summary
	Editorial *articles.EditorialDetails `json:"editorial,omitempty"`
}

func load(ctx context.Context, db reader, id string) (articles.Article, error) {
	var a articles.Article
	var meta, body []byte
	var stored storedSummary
	err := db.QueryRowContext(ctx, "SELECT summary,blocks FROM articles WHERE id=? AND status!='deleted'", id).Scan(&meta, &body)
	if errors.Is(err, sql.ErrNoRows) {
		return a, editorial.ErrMissing
	}
	if err != nil || json.Unmarshal(meta, &stored) != nil || json.Unmarshal(body, &a.Blocks) != nil || stored.ID != id {
		return a, corrupt
	}
	a.Summary, a.Editorial = stored.Summary, stored.Editorial
	return a, nil
}

func (t transaction) Save(ctx context.Context, a articles.Article, now time.Time) error {
	var meta, body, due any
	if a.Status != "deleted" {
		raw, err := json.Marshal(storedSummary{Summary: a.Summary, Editorial: a.Editorial})
		if err != nil {
			return err
		}
		blocks, err := json.Marshal(a.Blocks)
		if err != nil {
			return err
		}
		meta, body = string(raw), string(blocks)
		if a.ScheduledAt != "" {
			at, err := time.Parse(time.RFC3339, a.ScheduledAt)
			if err != nil {
				return articles.ErrSchedule
			}
			// Round up rather than make handoff available before its instant.
			due = at.Add(time.Millisecond - time.Nanosecond).UnixMilli()
		}
	}
	var result sql.Result
	var err error
	if a.Revision == 1 {
		result, err = t.tx.ExecContext(ctx, `INSERT INTO articles(id,revision,status,scheduled_ms,updated_ms,summary,blocks)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`, a.ID, a.Revision, a.Status, due, now.UnixMilli(), meta, body)
	} else {
		result, err = t.tx.ExecContext(ctx, `UPDATE articles SET revision=?,status=?,scheduled_ms=?,updated_ms=?,summary=?,blocks=?
      WHERE id=? AND revision=? AND status NOT IN ('confirmed','deleted')`, a.Revision, a.Status, due, now.UnixMilli(), meta, body, a.ID, a.Revision-1)
	}
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n != 1 {
		return articles.ErrConflict
	}
	return err
}
