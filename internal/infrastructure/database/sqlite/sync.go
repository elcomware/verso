package sqlite

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"time"
	"unicode/utf8"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

var _ projectsync.Local = Store{}

func (s Store) Changes(ctx context.Context, id string) (map[string]projectsync.State, error) {
	rows, err := s.DB.QueryContext(ctx, `
 SELECT id, coalesce(p.revision,0), coalesce(length(p.document),0),
 coalesce(b.local,0),coalesce(b.cloud,0),coalesce(b.enabled,0)
 FROM projects p FULL OUTER JOIN project_sync b USING(id)
 WHERE ?='' OR id=?`, id, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	states := make(map[string]projectsync.State)
	for rows.Next() {
		var key string
		var item projectsync.State
		if err := rows.Scan(&key, &item.Current, &item.Bytes, &item.Local, &item.Cloud, &item.Enabled); err != nil {
			return nil, err
		}
		states[key] = item
	}
	return states, rows.Err()
}

// Enable only the exact revision inspected by the user.
func (s Store) Consent(ctx context.Context, id string, rev int64, enabled bool) error {
	return check(s.DB.ExecContext(ctx, `INSERT INTO project_sync(id,local,cloud,enabled)
 SELECT id,0,0,? FROM projects WHERE id=? AND revision=?
 ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled`, enabled, id, rev))
}

func mark(ctx context.Context, db writer, id string, before projectsync.State, local, cloud int64) error {
	if before.Cloud == 0 && before.Current == 0 {
		return check(db.ExecContext(ctx, "INSERT INTO project_sync VALUES(?,?,?,1) ON CONFLICT DO NOTHING", id, local, cloud))
	}
	return check(db.ExecContext(ctx, "UPDATE project_sync SET local=?,cloud=? WHERE id=? AND local=? AND cloud=? AND enabled=1", local, cloud, id, before.Local, before.Cloud))
}
func (s Store) Acknowledge(ctx context.Context, id string, before projectsync.State, cloud int64) error {
	return mark(ctx, s.DB, id, before, before.Current, cloud)
}

// A conflict copy, its consent marker, the incoming version and the new base
// must commit together, including on interruption or another process's edit.
func (s Store) Apply(ctx context.Context, rev projectsync.Revision, before projectsync.State, incoming *project.Project, keepBoth bool) (string, error) {
	return s.apply(ctx, rev, before, incoming, keepBoth, "")
}

// Preserve an offline draft under the ID reserved for its copied local media.
// This new project is not opted in. A separate user action is required to sync it.
func (s Store) Branch(ctx context.Context, rev projectsync.Revision, before projectsync.State, incoming *project.Project, id string) (string, error) {
	if !project.ValidID(id) || id == rev.ID {
		return "", project.ErrInvalid
	}
	return s.apply(ctx, rev, before, incoming, true, id)
}
func (s Store) apply(ctx context.Context, rev projectsync.Revision, before projectsync.State, incoming *project.Project, keepBoth bool, branch string) (string, error) {
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	var copyID string
	if keepBoth && before.Current != 0 {
		var data []byte
		if err = tx.QueryRowContext(ctx, "SELECT document FROM projects WHERE id=? AND revision=?", rev.ID, before.Current).Scan(&data); err != nil {
			return "", err
		}
		var draft project.Project
		if err = json.Unmarshal(data, &draft); err != nil {
			return "", err
		}
		draft.ID, draft.Revision, draft.Updated = branch, 1, time.Now().UTC()
		if branch == "" {
			draft.ID = rand.Text()
		}
		const suffix = " (conflict copy)"
		for len(draft.Name)+len(suffix) > 400 {
			_, width := utf8.DecodeLastRuneInString(draft.Name)
			draft.Name = draft.Name[:len(draft.Name)-width]
		}
		draft.Name += suffix
		if err := draft.Validate(); err != nil {
			return "", err
		}
		if err = put(ctx, tx, draft, 0); err != nil {
			return "", err
		}
		if _, err = tx.ExecContext(ctx, "INSERT INTO project_sync VALUES(?,0,0,?)", draft.ID, branch == ""); err != nil {
			return "", err
		}
		copyID = draft.ID
	}
	var local int64
	if incoming != nil {
		doc := *incoming
		local = before.Current + 1
		doc.Revision = local
		if err = put(ctx, tx, doc, before.Current); err != nil {
			return "", err
		}
	} else if before.Current > 0 {
		if err = check(tx.ExecContext(ctx, "DELETE FROM projects WHERE id=? AND revision=?", rev.ID, before.Current)); err != nil {
			return "", err
		}
	}
	if err = mark(ctx, tx, rev.ID, before, local, rev.Revision); err != nil {
		return "", err
	}
	return copyID, tx.Commit()
}

var _ projectsync.Local = Store{}
