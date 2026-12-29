// Package hosted persists account projects, their source media and revision history.
package hosted

import (
	"context"
	"database/sql"

	"github.com/elcomware/verso/internal/ports/projectsync"
)

type Store struct{ db *sql.DB }

func New(db *sql.DB) *Store { return &Store{db: db} }

func (s *Store) Index(ctx context.Context, owner string) ([]projectsync.Revision, error) {
	rows, err := s.db.QueryContext(ctx, "SELECT id,revision,document IS NULL FROM account_projects WHERE account=? ORDER BY id", owner)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	index := []projectsync.Revision{}
	for rows.Next() {
		var item projectsync.Revision
		if err := rows.Scan(&item.ID, &item.Revision, &item.Deleted); err != nil {
			return nil, err
		}
		index = append(index, item)
	}
	return index, rows.Err()
}

func (s *Store) Current(ctx context.Context, owner, id string, revision int64) ([]byte, error) {
	const query = "SELECT document FROM account_projects WHERE account=? AND id=? AND document IS NOT NULL"
	if revision == 0 {
		return document(s.db.QueryRowContext(ctx, query, owner, id))
	}
	return document(s.db.QueryRowContext(ctx, query+" AND revision=?", owner, id, revision))
}

func document(row *sql.Row) ([]byte, error) {
	var raw []byte
	err := row.Scan(&raw)
	if err == sql.ErrNoRows {
		return nil, projectsync.ErrNotFound
	}
	return raw, err
}

func (s *Store) Commit(ctx context.Context, write projectsync.ProjectWrite) error {
	owner, id, payload, expected, capacity := write.Workspace, write.ID, write.Document, write.Expected, write.Capacity
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if owner != write.Author {
		var role string
		if tx.QueryRowContext(ctx, "SELECT role FROM organisation_members WHERE organisation=? AND account=? AND pending=0", owner, write.Author).Scan(&role) != nil || role != "owner" && (role != "editor" || payload == nil) {
			return projectsync.ErrAccess
		}
	}
	var result sql.Result
	if expected == 0 {
		result, err = tx.ExecContext(ctx, "INSERT INTO account_projects(account,id,revision,document) SELECT ?,?,1,? WHERE (SELECT COUNT(*) FROM account_projects WHERE account=? AND document IS NOT NULL)<? ON CONFLICT DO NOTHING", owner, id, payload, owner, capacity)
	} else {
		// Retain the revision after deletion so an offline client cannot revive it.
		result, err = tx.ExecContext(ctx, "UPDATE account_projects SET revision=revision+1,document=? WHERE account=? AND id=? AND revision=? AND document IS NOT NULL", payload, owner, id, expected)
	}
	if err != nil {
		return err
	}
	count, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if count != 1 {
		if expected == 0 {
			var existing bool
			if tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM account_projects WHERE account=? AND id=?)", owner, id).Scan(&existing) == nil && !existing {
				return projectsync.ErrProjectLimit
			}
		}
		return projectsync.ErrChanged
	}
	if owner != write.Author && payload != nil {
		if _, err = tx.ExecContext(ctx, "INSERT INTO organisation_authors VALUES(?,?,?,?)", owner, id, expected+1, write.Author); err != nil {
			return err
		}
	}
	return tx.Commit()
}
