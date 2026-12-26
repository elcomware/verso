package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"github.com/elcomware/social-studio/internal/project"
	_ "modernc.org/sqlite"
	"time"
)

type Store struct{ DB *sql.DB }

func Open(path string) (Store, error) {
	db, e := sql.Open("sqlite", path)
	if e != nil {
		return Store{}, e
	}
	db.SetMaxOpenConns(1)
	_, e = db.Exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, name TEXT NOT NULL, revision INTEGER NOT NULL, updated INTEGER NOT NULL, document BLOB NOT NULL); CREATE TABLE IF NOT EXISTS project_sync(id TEXT PRIMARY KEY,local INTEGER NOT NULL,cloud INTEGER NOT NULL,enabled INTEGER NOT NULL)")
	if e != nil {
		db.Close()
		return Store{}, e
	}
	return Store{db}, nil
}
func (s Store) All(ctx context.Context) ([]project.Summary, error) {
	r, e := s.DB.QueryContext(ctx, "SELECT id,name,revision,updated FROM projects ORDER BY updated DESC,id")
	if e != nil {
		return nil, e
	}
	defer r.Close()
	out := []project.Summary{}
	for r.Next() {
		var item project.Summary
		var t int64
		if e = r.Scan(&item.ID, &item.Name, &item.Revision, &t); e != nil {
			return nil, e
		}
		item.Updated = time.UnixMilli(t).UTC()
		out = append(out, item)
	}
	return out, r.Err()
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
