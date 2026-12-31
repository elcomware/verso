package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func (s Store) Versions(ctx context.Context, id string) ([]projectsync.Version, error) {
	rows, err := s.DB.QueryContext(ctx, "SELECT revision,updated FROM project_history WHERE id=? ORDER BY revision DESC", id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []projectsync.Version{}
	for rows.Next() {
		var v projectsync.Version
		var ms int64
		if err := rows.Scan(&v.Revision, &ms); err != nil {
			return nil, err
		}
		v.Updated = time.UnixMilli(ms).UTC()
		out = append(out, v)
	}
	return out, rows.Err()
}

func (s Store) Version(ctx context.Context, id string, n int64) (project.Project, error) {
	var data []byte
	var v project.Project
	err := s.DB.QueryRowContext(ctx, "SELECT document FROM project_history WHERE id=? AND revision=?", id, n).Scan(&data)
	if errors.Is(err, sql.ErrNoRows) {
		return v, project.ErrMissing
	}
	if err != nil {
		return v, err
	}
	err = json.Unmarshal(data, &v)
	return v, err
}
