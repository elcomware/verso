// Package postgres implements the project port for a private server.
// The host supplies a database pool and an authenticated workspace. Neither
// connection details nor the workspace key come from a project document.
package postgres

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"github.com/elcomware/social-studio/internal/application"
	"github.com/elcomware/social-studio/internal/project"
)

type Store struct {
	db        *sql.DB
	workspace string
}

var _ application.Store = Store{}

// Init runs once before serving. The caller owns the connection pool.
func Init(ctx context.Context, db *sql.DB) error {
	_, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS studio_projects(
    workspace TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL,
    revision BIGINT NOT NULL CHECK(revision>0), updated BIGINT NOT NULL,
    document BYTEA NOT NULL, PRIMARY KEY(workspace,id))`)
	return err
}

func New(db *sql.DB, workspace string) (Store, error) {
	if db == nil || !project.ValidID(workspace) {
		return Store{}, project.ErrInvalid
	}
	return Store{db, workspace}, nil
}

func (s Store) All(ctx context.Context) ([]project.Summary, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id,name,revision,updated FROM studio_projects WHERE workspace=$1 ORDER BY updated DESC,id`, s.workspace)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []project.Summary{}
	for rows.Next() {
		var v project.Summary
		var updated int64
		if err := rows.Scan(&v.ID, &v.Name, &v.Revision, &updated); err != nil {
			return nil, err
		}
		v.Updated = time.UnixMilli(updated).UTC()
		items = append(items, v)
	}
	return items, rows.Err()
}

func (s Store) Get(ctx context.Context, id string) (project.Project, error) {
	var v project.Project
	var data []byte
	var rev int64
	err := s.db.QueryRowContext(ctx, `SELECT revision,document FROM studio_projects WHERE workspace=$1 AND id=$2`, s.workspace, id).Scan(&rev, &data)
	if errors.Is(err, sql.ErrNoRows) {
		return v, project.ErrMissing
	}
	if err != nil {
		return v, err
	}
	if len(data) > project.MaxBytes || json.Unmarshal(data, &v) != nil || v.ID != id || v.Revision != rev {
		return project.Project{}, project.ErrInvalid
	}
	return v, v.Validate()
}

func changed(r sql.Result, err error) error {
	if err != nil {
		return err
	}
	n, err := r.RowsAffected()
	if err == nil && n == 0 {
		return project.ErrConflict
	}
	return err
}

func (s Store) Put(ctx context.Context, p project.Project, expected int64) error {
	if expected < 0 || p.Revision <= 0 || p.Revision != expected+1 {
		return project.ErrInvalid
	}
	data, err := json.Marshal(p)
	if err != nil || len(data) > project.MaxBytes {
		return project.ErrInvalid
	}
	if expected == 0 {
		return changed(s.db.ExecContext(ctx, `INSERT INTO studio_projects(workspace,id,name,revision,updated,document)
        VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(workspace,id) DO NOTHING`, s.workspace, p.ID, p.Name, p.Revision, p.Updated.UnixMilli(), data))
	}
	return changed(s.db.ExecContext(ctx, `UPDATE studio_projects SET name=$1,revision=$2,updated=$3,document=$4
    WHERE workspace=$5 AND id=$6 AND revision=$7`, p.Name, p.Revision, p.Updated.UnixMilli(), data, s.workspace, p.ID, expected))
}

func (s Store) Remove(ctx context.Context, id string, rev int64) error {
	return changed(s.db.ExecContext(ctx, `DELETE FROM studio_projects WHERE workspace=$1 AND id=$2 AND revision=$3`, s.workspace, id, rev))
}
