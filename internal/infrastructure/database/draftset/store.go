// Package draftset commits a reviewed local draft set and its receipt in
// one SQLite transaction, reusing the native create-only document stores.
package draftset

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"github.com/elcomware/verso/internal/domain/articles"
	core "github.com/elcomware/verso/internal/domain/draftset"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/infrastructure/database/editorial"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

type Store struct {
	db              *sql.DB
	now             func() time.Time
	rules           plans.Source
	articles, video bool
}

func Open(db *sql.DB, now func() time.Time, rules plans.Source, articles, video bool) (Store, error) {
	_, e := db.Exec(`CREATE TABLE IF NOT EXISTS reviewed_draft_sets(
 id TEXT PRIMARY KEY, source_id TEXT NOT NULL, source_revision INTEGER NOT NULL,
 source BLOB NOT NULL, receipt BLOB NOT NULL, UNIQUE(source_id,source_revision));
 CREATE TRIGGER IF NOT EXISTS immutable_reviewed_draft_set BEFORE UPDATE ON reviewed_draft_sets
 BEGIN SELECT RAISE(ABORT,'immutable draft-set receipt'); END;
 CREATE TRIGGER IF NOT EXISTS immutable_reviewed_draft_set_delete BEFORE DELETE ON reviewed_draft_sets
 BEGIN SELECT RAISE(ABORT,'immutable draft-set receipt'); END;`)
	if e == nil {
		e = initLineage(db)
	}
	return Store{db, now, rules, articles, video}, e
}
func load(ctx context.Context, tx *sql.Tx, id string) (core.Receipt, error) {
	var raw []byte
	var receipt core.Receipt
	if !project.ValidID(id) {
		return receipt, core.ErrInvalid
	}
	e := tx.QueryRowContext(ctx, "SELECT receipt FROM reviewed_draft_sets WHERE id=?", id).Scan(&raw)
	if errors.Is(e, sql.ErrNoRows) {
		return receipt, core.ErrMissing
	}
	if e != nil {
		return receipt, e
	}
	if json.Unmarshal(raw, &receipt) != nil || receipt.ID != id {
		return core.Receipt{}, core.ErrInvalid
	}
	// A project can later become owner-only. Historical receipt IDs must
	// not bypass native scope. A deleted project remains historical.
	for _, slot := range receipt.Outputs {
		if core.IsDocument(slot.Kind) {
			continue
		}
		var doc []byte
		err := tx.QueryRowContext(ctx, "SELECT document FROM projects WHERE id=?", slot.ID).Scan(&doc)
		if errors.Is(err, sql.ErrNoRows) {
			continue
		}
		if err != nil {
			return core.Receipt{}, err
		}
		var p project.Project
		if json.Unmarshal(doc, &p) != nil || p.ID != slot.ID || p.PrivateOwner() {
			return core.Receipt{}, core.ErrAccess
		}
	}
	return receipt, nil
}
func (s Store) Get(ctx context.Context, id string) (core.Receipt, error) {
	tx, e := s.db.BeginTx(ctx, nil)
	if e != nil {
		return core.Receipt{}, e
	}
	defer tx.Rollback()
	v, e := load(ctx, tx, id)
	if e != nil {
		return core.Receipt{}, e
	}
	// No editable content is returned by this historical receipt endpoint.
	return v, tx.Commit()
}
func (s Store) Commit(ctx context.Context, r core.Request, mixed bool) (core.Receipt, error) {
	receipt, e := r.Validate(mixed)
	if e != nil {
		return core.Receipt{}, e
	}
	// The policy callback can use this same single SQLite connection, so
	// resolve before the transaction. An unavailable current policy denies
	// new creation; historical receipt replay is not a new entitlement.
	var rules plans.Rules
	if s.rules != nil {
		rules = s.rules(ctx)
	}
	tx, e := s.db.BeginTx(ctx, nil)
	if e != nil {
		return core.Receipt{}, e
	}
	defer tx.Rollback()
	old, e := load(ctx, tx, r.ID)
	if e == nil {
		if old.RequestDigest != receipt.RequestDigest {
			return core.Receipt{}, core.ErrConflict
		}
		return old, tx.Commit()
	}
	if !errors.Is(e, core.ErrMissing) {
		return core.Receipt{}, e
	}
	if e = r.CheckRules(rules, s.articles, s.video); e != nil {
		return core.Receipt{}, e
	}
	var latest sql.NullInt64
	if e = tx.QueryRowContext(ctx, "SELECT max(source_revision) FROM reviewed_draft_sets WHERE source_id=?", r.Source.ID).Scan(&latest); e != nil {
		return core.Receipt{}, e
	}
	if latest.Valid && r.Source.Revision <= latest.Int64 {
		return core.Receipt{}, core.ErrConflict
	}
	var count int
	if e = tx.QueryRowContext(ctx, "SELECT count(*) FROM projects").Scan(&count); e != nil {
		return core.Receipt{}, e
	}
	var articleTable bool
	if e = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='articles')").Scan(&articleTable); e != nil {
		return core.Receipt{}, e
	}
	if mixed && !articleTable {
		return core.Receipt{}, core.ErrAccess
	}
	if articleTable {
		var n int
		if e = tx.QueryRowContext(ctx, "SELECT count(*) FROM articles WHERE status!='deleted'").Scan(&n); e != nil {
			return core.Receipt{}, e
		}
		count += n
	}
	if count+len(r.Outputs) > rules["projects"] {
		return core.Receipt{}, core.ErrAccess
	}
	now := s.now().UTC()
	for _, o := range r.Outputs {
		// IDs are new across both native stores and historical lineage.
		var exists bool
		if e = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM reviewed_draft_set_outputs WHERE native_id=?)", o.ID).Scan(&exists); e != nil {
			return core.Receipt{}, e
		}
		if exists {
			return core.Receipt{}, core.ErrConflict
		}
		if e = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM projects WHERE id=?)", o.ID).Scan(&exists); e != nil {
			return core.Receipt{}, e
		}
		if exists {
			return core.Receipt{}, core.ErrConflict
		}
		if articleTable {
			if e = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM articles WHERE id=?)", o.ID).Scan(&exists); e != nil {
				return core.Receipt{}, e
			}
			if exists {
				return core.Receipt{}, core.ErrConflict
			}
		}
		if o.Project != nil {
			prepared, e := projectsync.PrepareNewProject(*o.Project, false, now)
			if e != nil {
				return core.Receipt{}, e
			}
			e = sqlite.InsertPreparedProject(ctx, tx, prepared)
			if e != nil {
				if errors.Is(e, project.ErrConflict) {
					return core.Receipt{}, core.ErrConflict
				}
				return core.Receipt{}, e
			}
		} else {
			e = editorial.InsertNewDraft(ctx, tx, *o.Document, now)
			if e != nil {
				if errors.Is(e, articles.ErrConflict) {
					return core.Receipt{}, core.ErrConflict
				}
				return core.Receipt{}, e
			}
		}
	}
	source, e := json.Marshal(r.Source)
	if e != nil {
		return core.Receipt{}, e
	}
	raw, e := json.Marshal(receipt)
	if e != nil {
		return core.Receipt{}, e
	}
	if _, e = tx.ExecContext(ctx, "INSERT INTO reviewed_draft_sets(id,source_id,source_revision,source,receipt) VALUES(?,?,?,?,?)", r.ID, r.Source.ID, r.Source.Revision, source, raw); e != nil {
		return core.Receipt{}, e
	}
	for _, slot := range receipt.Outputs {
		if _, e = tx.ExecContext(ctx, "INSERT INTO reviewed_draft_set_outputs(set_id,slot_id,kind,native_id,tracked,deleted) VALUES(?,?,?,?,1,0)", receipt.ID, slot.SlotID, slot.Kind, slot.ID); e != nil {
			return core.Receipt{}, e
		}
	}
	if e = tx.Commit(); e != nil {
		return core.Receipt{}, e
	}
	return receipt, nil
}
