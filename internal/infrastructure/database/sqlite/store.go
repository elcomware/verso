package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	"github.com/elcomware/verso/internal/infrastructure/database/projectlist"
	"github.com/elcomware/verso/internal/ports"

	_ "modernc.org/sqlite"
)

type Store struct{ DB *sql.DB }

var _ ports.ProjectStore = Store{}

func Open(path string) (Store, error) {
	db, e := sql.Open("sqlite", path)
	if e != nil {
		return Store{}, e
	}
	db.SetMaxOpenConns(1)
	if _, e = db.Exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL"); e == nil {
		e = migrations.SQLiteProjects(db)
	}
	if e != nil {
		db.Close()
		return Store{}, e
	}
	return Store{db}, nil
}
func (s Store) All(ctx context.Context) ([]project.Summary, error) {
	return projectlist.Read(ctx, s.DB,
		`SELECT p.id,p.name,p.revision,p.updated,COALESCE(m.format,''),COALESCE(m.content_type,''),
            CASE WHEN m.id IS NULL THEN p.document END
         FROM projects p LEFT JOIN project_library m USING(id, revision)`,
		`INSERT INTO project_library(format,content_type,id,revision)
         SELECT ?,?,id,revision FROM projects WHERE id=? AND revision=?
         ON CONFLICT(id) DO UPDATE SET format=excluded.format,content_type=excluded.content_type,revision=excluded.revision`)
}
func (s Store) Get(ctx context.Context, id string) (project.Project, error) {
	var v project.Project
	var data []byte
	e := s.DB.QueryRowContext(ctx, "SELECT document FROM projects WHERE id=?", id).Scan(&data)
	if errors.Is(e, sql.ErrNoRows) {
		return v, project.ErrMissing
	}
	if e != nil {
		return v, e
	}
	if e = json.Unmarshal(data, &v); e != nil {
		return v, e
	}
	return v, v.Validate()
}
func check(r sql.Result, e error) error {
	if e != nil {
		return e
	}
	n, e := r.RowsAffected()
	if e == nil && n == 0 {
		return project.ErrConflict
	}
	return e
}
func (s Store) Put(ctx context.Context, v project.Project, expected int64) error {
	return put(ctx, s.DB, v, expected)
}

// InsertPreparedProject allows a host compound transaction to share native
// create-only persistence; the caller must use the application validation.
func InsertPreparedProject(ctx context.Context, tx *sql.Tx, p project.Project) error {
	if p.Revision != 1 {
		return project.ErrConflict
	}
	return put(ctx, tx, p, 0)
}

// UpdatePreparedProject uses the same native CAS and serialization as Store.Put.
func UpdatePreparedProject(ctx context.Context, tx *sql.Tx, p project.Project, expected int64) error {
	if expected < 1 || p.Revision != expected+1 {
		return project.ErrConflict
	}
	return put(ctx, tx, p, expected)
}

type writer interface {
	ExecContext(context.Context, string, ...any) (sql.Result, error)
}

func put(ctx context.Context, db writer, v project.Project, expected int64) error {
	data, e := json.Marshal(v)
	if e != nil {
		return e
	}
	if len(data) > project.MaxBytes {
		return project.ErrInvalid
	}
	if expected == 0 {
		return check(db.ExecContext(ctx, "INSERT INTO projects VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING", v.ID, v.Name, v.Revision, v.Updated.UnixMilli(), data))
	}
	return check(db.ExecContext(ctx, "UPDATE projects SET name=?,revision=?,updated=?,document=? WHERE id=? AND revision=?", v.Name, v.Revision, v.Updated.UnixMilli(), data, v.ID, expected))
}
func (s Store) Remove(ctx context.Context, id string, v int64) error {
	return check(s.DB.ExecContext(ctx, "DELETE FROM projects WHERE id=? AND revision=?", id, v))
}

// RestrictedIDs avoids materializing full design documents for library lists.
func (s Store) RestrictedIDs(ctx context.Context) (map[string]bool, error) {
	rows, err := s.DB.QueryContext(ctx, `SELECT id FROM projects WHERE instr(CAST(document AS TEXT),'"ownerRestricted":true')>0`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	ids := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids[id] = true
	}
	return ids, rows.Err()
}
