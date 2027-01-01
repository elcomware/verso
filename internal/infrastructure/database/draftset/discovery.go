package draftset

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"slices"

	core "github.com/elcomware/verso/internal/domain/draftset"
	"github.com/elcomware/verso/internal/domain/project"
)

// The native document stores remain authoritative. This small index records
// only birth identity and permanent deletion, never editable content.
func initLineage(db *sql.DB) error {
	tx, e := db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	_, e = tx.Exec(`CREATE TABLE IF NOT EXISTS reviewed_draft_set_outputs(
 set_id TEXT NOT NULL, slot_id TEXT NOT NULL, kind TEXT NOT NULL, native_id TEXT NOT NULL,
 tracked INTEGER NOT NULL CHECK(tracked IN (0,1)), deleted INTEGER NOT NULL CHECK(deleted IN (0,1)),
 PRIMARY KEY(set_id,slot_id));
 CREATE INDEX IF NOT EXISTS draft_set_output_native ON reviewed_draft_set_outputs(native_id);
 CREATE TRIGGER IF NOT EXISTS draft_set_project_deleted AFTER DELETE ON projects
 BEGIN UPDATE reviewed_draft_set_outputs SET deleted=1 WHERE native_id=OLD.id
 AND kind NOT IN ('article','book') AND deleted=0; END;
 CREATE TRIGGER IF NOT EXISTS draft_set_output_terminal BEFORE UPDATE ON reviewed_draft_set_outputs
 WHEN NEW.set_id IS NOT OLD.set_id OR NEW.slot_id IS NOT OLD.slot_id OR NEW.kind IS NOT OLD.kind
 OR NEW.native_id IS NOT OLD.native_id OR NEW.tracked IS NOT OLD.tracked OR NEW.deleted<OLD.deleted
 BEGIN SELECT RAISE(ABORT,'immutable output identity'); END;
 CREATE TRIGGER IF NOT EXISTS draft_set_output_no_delete BEFORE DELETE ON reviewed_draft_set_outputs
 BEGIN SELECT RAISE(ABORT,'immutable output identity'); END;`)
	if e != nil {
		return e
	}
	// Old C receipts lack a birth tracker. Do not guess whether a live ID
	// has been removed/reused before upgrade. Historical source can still be
	// recovered, but output identity is explicitly unverified.
	_, e = tx.Exec(`INSERT OR IGNORE INTO reviewed_draft_set_outputs(set_id,slot_id,kind,native_id,tracked,deleted)
 SELECT d.id,json_extract(o.value,'$.slotId'),json_extract(o.value,'$.kind'),json_extract(o.value,'$.id'),0,0
 FROM reviewed_draft_sets d,json_each(d.receipt,'$.outputs') o
 WHERE json_extract(o.value,'$.kind') NOT IN ('article','book');
 UPDATE reviewed_draft_set_outputs SET deleted=1 WHERE kind NOT IN ('article','book') AND deleted=0
 AND NOT EXISTS(SELECT 1 FROM projects p WHERE p.id=native_id);
 INSERT OR IGNORE INTO reviewed_draft_set_outputs(set_id,slot_id,kind,native_id,tracked,deleted)
 SELECT d.id,json_extract(o.value,'$.slotId'),json_extract(o.value,'$.kind'),json_extract(o.value,'$.id'),0,0
 FROM reviewed_draft_sets d,json_each(d.receipt,'$.outputs') o
 WHERE json_extract(o.value,'$.kind') IN ('article','book');`)
	if e != nil {
		return e
	}
	var articleTable bool
	if e = tx.QueryRow("SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='articles')").Scan(&articleTable); e != nil {
		return e
	}
	if articleTable {
		_, e = tx.Exec(`CREATE TRIGGER IF NOT EXISTS draft_set_article_deleted AFTER UPDATE OF status ON articles
 WHEN NEW.status='deleted'
 BEGIN UPDATE reviewed_draft_set_outputs SET deleted=1 WHERE native_id=OLD.id AND kind IN ('article','book') AND deleted=0; END;
 CREATE TRIGGER IF NOT EXISTS draft_set_article_removed AFTER DELETE ON articles
 BEGIN UPDATE reviewed_draft_set_outputs SET deleted=1 WHERE native_id=OLD.id AND kind IN ('article','book') AND deleted=0; END;
 UPDATE reviewed_draft_set_outputs SET deleted=1 WHERE kind IN ('article','book') AND deleted=0
 AND NOT EXISTS(SELECT 1 FROM articles a WHERE a.id=native_id AND a.status!='deleted');`)
		if e != nil {
			return e
		}
	}
	return tx.Commit()
}

type OutputState struct {
	core.Slot
	CurrentRevision *int64 `json:"currentRevision,omitempty"`
	State           string `json:"state"`
	Reason          string `json:"reason,omitempty"`
	DocumentStatus  string `json:"documentStatus,omitempty"`
}
type Manifest struct {
	Receipt core.Receipt  `json:"receipt"`
	Source  core.Source   `json:"source"`
	Outputs []OutputState `json:"outputs"`
}
type Summary struct {
	ID             string   `json:"id"`
	SourceID       string   `json:"sourceId"`
	SourceRevision int64    `json:"sourceRevision"`
	Title          string   `json:"title"`
	Language       string   `json:"language"`
	Kinds          []string `json:"kinds"`
}
type Page struct {
	Items []Summary `json:"items"`
	Next  string    `json:"next,omitempty"`
}

func source(ctx context.Context, tx *sql.Tx, v core.Receipt) (core.Source, error) {
	var body []byte
	var id string
	var rev int64
	var s core.Source
	e := tx.QueryRowContext(ctx, "SELECT source_id,source_revision,source FROM reviewed_draft_sets WHERE id=?", v.ID).Scan(&id, &rev, &body)
	if e != nil {
		return s, e
	}
	hash := sha256.Sum256(body)
	if id != v.SourceID || rev != v.SourceRevision || hex.EncodeToString(hash[:]) != v.SourceDigest || json.Unmarshal(body, &s) != nil ||
		s.ID != id || s.Revision != rev || len(s.RequestedKinds) != len(v.Outputs) || len(s.Variants) != len(v.Outputs) {
		return core.Source{}, core.ErrInvalid
	}
	for i, o := range v.Outputs {
		if o.Kind != s.RequestedKinds[i] || o.SlotID != o.Kind || s.Variants[i].SlotID != o.SlotID || !project.ValidID(o.ID) || o.Revision != 1 {
			return core.Source{}, core.ErrInvalid
		}
	}
	return s, nil
}
func (s Store) output(ctx context.Context, tx *sql.Tx, id string, slot core.Slot) (OutputState, error) {
	o := OutputState{Slot: slot, State: "unavailable"}
	var tracked, deleted bool
	var kind, nativeID string
	e := tx.QueryRowContext(ctx, "SELECT kind,native_id,tracked,deleted FROM reviewed_draft_set_outputs WHERE set_id=? AND slot_id=?", id, slot.SlotID).Scan(&kind, &nativeID, &tracked, &deleted)
	if e != nil {
		return o, e
	}
	if kind != slot.Kind || nativeID != slot.ID {
		return o, core.ErrInvalid
	}
	if deleted {
		o.State = "deleted"
		return o, nil
	}
	var revision int64
	if core.IsDocument(slot.Kind) {
		if !s.articles {
			o.Reason = "module-unavailable"
			return o, nil
		}
		var raw []byte
		var status string
		e = tx.QueryRowContext(ctx, "SELECT revision,status,summary FROM articles WHERE id=?", slot.ID).Scan(&revision, &status, &raw)
		if errors.Is(e, sql.ErrNoRows) || e == nil && status == "deleted" {
			o.State = "deleted"
			return o, nil
		}
		if e != nil {
			return o, e
		}
		// Read only authoritative metadata; no body, private editorial comments
		// or CMS/site/receipt is returned in the discovery projection.
		var meta struct {
			ID       string `json:"id"`
			Kind     string `json:"kind"`
			Revision int64  `json:"revision"`
			Status   string `json:"status"`
		}
		if json.Unmarshal(raw, &meta) != nil || meta.ID != slot.ID || meta.Kind != slot.Kind || meta.Revision != revision || meta.Status != status {
			return o, core.ErrAccess
		}
		if !slices.Contains([]string{"draft", "awaiting", "queued", "cancelled", "confirmed"}, status) {
			return o, core.ErrAccess
		}
		if !tracked {
			o.Reason = "legacy-unverified"
			return o, nil
		}
		o.DocumentStatus = status
	} else {
		if slot.Kind == "video" && !s.video {
			o.Reason = "module-unavailable"
			return o, nil
		}
		var raw []byte
		e = tx.QueryRowContext(ctx, "SELECT revision,document FROM projects WHERE id=?", slot.ID).Scan(&revision, &raw)
		if errors.Is(e, sql.ErrNoRows) {
			o.State = "deleted"
			return o, nil
		}
		if e != nil {
			return o, e
		}
		var p project.Project
		if json.Unmarshal(raw, &p) != nil || p.ID != slot.ID || p.Revision != revision || p.Validate() != nil || p.PrivateOwner() {
			return o, core.ErrAccess
		}
		if !tracked {
			o.Reason = "legacy-unverified"
			return o, nil
		}
		kind := slot.Kind
		if kind == "post" {
			kind = "poster"
		}
		if p.Category() != kind {
			o.Reason = "kind-changed"
			o.CurrentRevision = &revision
			return o, nil
		}
	}
	if !tracked {
		o.Reason = "legacy-unverified"
		return o, nil
	}
	o.CurrentRevision = &revision
	if revision == slot.Revision {
		o.State = "current"
	} else if revision > slot.Revision {
		o.State = "stale"
	} else {
		o.Reason = "revision-invalid"
	}
	return o, nil
}
func (s Store) manifest(ctx context.Context, tx *sql.Tx, id string) (Manifest, error) {
	v, e := load(ctx, tx, id)
	if e != nil {
		return Manifest{}, e
	}
	src, e := source(ctx, tx, v)
	if e != nil {
		return Manifest{}, e
	}
	m := Manifest{Receipt: v, Source: src, Outputs: []OutputState{}}
	for _, slot := range v.Outputs {
		o, e := s.output(ctx, tx, v.ID, slot)
		if e != nil {
			return Manifest{}, e
		}
		m.Outputs = append(m.Outputs, o)
	}
	return m, nil
}
func (s Store) Manifest(ctx context.Context, id string) (Manifest, error) {
	tx, e := s.db.BeginTx(ctx, nil)
	if e != nil {
		return Manifest{}, e
	}
	defer tx.Rollback()
	m, e := s.manifest(ctx, tx, id)
	if e != nil {
		return Manifest{}, e
	}
	return m, tx.Commit()
}

// ErrNoCommittedSource means only that no latest receipt exists in the
// already-authorized selected workspace. Missing historical revisions or
// unreadable manifests retain their separate errors.
var ErrNoCommittedSource = errors.New("no committed source in this workspace")

func (s Store) BySource(ctx context.Context, id string, revision int64) (Manifest, error) {
	if !project.ValidID(id) || revision < 0 || revision > 9007199254740991 {
		return Manifest{}, core.ErrInvalid
	}
	tx, e := s.db.BeginTx(ctx, nil)
	if e != nil {
		return Manifest{}, e
	}
	defer tx.Rollback()
	var setID string
	if revision == 0 {
		e = tx.QueryRowContext(ctx, "SELECT id FROM reviewed_draft_sets WHERE source_id=? ORDER BY source_revision DESC LIMIT 1", id).Scan(&setID)
	} else {
		e = tx.QueryRowContext(ctx, "SELECT id FROM reviewed_draft_sets WHERE source_id=? AND source_revision=?", id, revision).Scan(&setID)
	}
	if errors.Is(e, sql.ErrNoRows) {
		if revision == 0 {
			return Manifest{}, ErrNoCommittedSource
		}
		return Manifest{}, core.ErrMissing
	}
	if e != nil {
		return Manifest{}, e
	}
	m, e := s.manifest(ctx, tx, setID)
	if e != nil {
		return Manifest{}, e
	}
	return m, tx.Commit()
}
func (s Store) List(ctx context.Context, after string) (Page, error) {
	if after != "" && !project.ValidID(after) {
		return Page{}, core.ErrInvalid
	}
	tx, e := s.db.BeginTx(ctx, nil)
	if e != nil {
		return Page{}, e
	}
	defer tx.Rollback()
	page := Page{Items: []Summary{}}
	cursor := after
	// List latest committed revision of each source, not every materialization
	// or a client-generated ID. Old manifests remain available by exact key.
	for {
		rows, e := tx.QueryContext(ctx, `SELECT d.id FROM reviewed_draft_sets d
 WHERE d.source_revision=(SELECT max(v.source_revision) FROM reviewed_draft_sets v WHERE v.source_id=d.source_id)
 AND d.id>? ORDER BY d.id LIMIT 64`, cursor)
		if e != nil {
			return Page{}, e
		}
		ids := []string{}
		for rows.Next() {
			var id string
			if e = rows.Scan(&id); e != nil {
				rows.Close()
				return Page{}, e
			}
			ids = append(ids, id)
		}
		e = rows.Err()
		rows.Close()
		if e != nil {
			return Page{}, e
		}
		for _, id := range ids {
			cursor = id
			m, e := s.manifest(ctx, tx, id)
			// Current native owner visibility and document metadata are rechecked;
			// never emit a hidden source ID/cursor or fall back to an older revision.
			if errors.Is(e, core.ErrAccess) {
				continue
			}
			if e != nil {
				return Page{}, e
			}
			if len(page.Items) == 30 {
				page.Next = page.Items[len(page.Items)-1].ID
				return page, tx.Commit()
			}
			page.Items = append(page.Items, Summary{m.Receipt.ID, m.Receipt.SourceID, m.Receipt.SourceRevision, m.Source.Title, m.Source.Language, m.Source.RequestedKinds})
		}
		if len(ids) < 64 {
			break
		}
	}
	return page, tx.Commit()
}

// ManifestInTransaction is the same private, read-only native lineage
// check for a compound operation in the selected workspace transaction.
func ManifestInTransaction(ctx context.Context, tx *sql.Tx, id string, articles, video bool) (Manifest, error) {
	return (Store{articles: articles, video: video}).manifest(ctx, tx, id)
}
