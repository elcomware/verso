// Package postgres implements the project port for a private server.
// The host supplies a database pool and an authenticated workspace. Neither
// connection details nor the workspace key come from a project document.
package postgres

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	"github.com/elcomware/verso/internal/infrastructure/database/projectlist"
	"github.com/elcomware/verso/internal/ports"
)

type Store struct {
	db        *sql.DB
	workspace string
}

var _ ports.ProjectStore = Store{}

// Init runs once before serving. The caller owns the connection pool.
func Init(ctx context.Context, db *sql.DB) error {
	return migrations.PostgresProjects(ctx, db)
}

func New(db *sql.DB, workspace string) (Store, error) {
	if db == nil || !project.ValidID(workspace) {
		return Store{}, project.ErrInvalid
	}
	return Store{db, workspace}, nil
}

func (s Store) All(ctx context.Context) ([]project.Summary, error) {
	return projectlist.Read(ctx, s.db,
		`SELECT p.id,p.name,p.revision,p.updated,COALESCE(m.format,''),COALESCE(m.content_type,''),
            CASE WHEN m.id IS NULL THEN p.document END
         FROM studio_projects p LEFT JOIN studio_project_library m USING(workspace,id,revision)
         WHERE p.workspace=$1`,
		`INSERT INTO studio_project_library(format,content_type,id,revision,workspace)
         SELECT $1,$2,id,revision,workspace FROM studio_projects WHERE id=$3 AND revision=$4 AND workspace=$5
         ON CONFLICT(workspace,id) DO UPDATE SET format=excluded.format,content_type=excluded.content_type,revision=excluded.revision`, s.workspace)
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
