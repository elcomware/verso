package campaigndb

import (
	"context"
	"database/sql"
	"errors"

	core "github.com/elcomware/verso/internal/domain/campaign"
	draft "github.com/elcomware/verso/internal/domain/draftset"
	"github.com/elcomware/verso/internal/domain/project"
	sets "github.com/elcomware/verso/internal/infrastructure/database/draftset"
)

// DraftSetOrigin references one immutable reviewed AgentV1 source snapshot.
// Controlled facts retain their own corrective revision sequence; there is
// no second editable copy of the reviewed brief or native document.
type DraftSetOrigin struct {
	DraftSetID     string `json:"draftSetId"`
	SourceID       string `json:"sourceId"`
	SourceRevision int64  `json:"sourceRevision"`
	SourceDigest   string `json:"sourceDigest"`
}
type OriginLookup struct {
	Origin           DraftSetOrigin  `json:"origin"`
	CampaignID       string          `json:"campaignId,omitempty"`
	ControlledOrigin *DraftSetOrigin `json:"controlledOrigin,omitempty"`
}

func originFrom(m sets.Manifest) DraftSetOrigin {
	return DraftSetOrigin{m.Receipt.ID, m.Receipt.SourceID, m.Receipt.SourceRevision, m.Receipt.SourceDigest}
}
func (r Repository) manifest(ctx context.Context, tx *sql.Tx, id string) (sets.Manifest, error) {
	if !project.ValidID(id) {
		return sets.Manifest{}, core.ErrInvalid
	}
	var table bool
	if e := tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='reviewed_draft_set_outputs')").Scan(&table); e != nil {
		return sets.Manifest{}, e
	}
	if !table {
		return sets.Manifest{}, ErrMissing
	}
	m, e := sets.ManifestInTransaction(ctx, tx, id, r.articles, r.video)
	if errors.Is(e, draft.ErrMissing) || errors.Is(e, draft.ErrAccess) {
		return sets.Manifest{}, ErrMissing
	}
	return m, e
}

// A pre-origin controlled graph written against generated output IDs may
// already exist. Do not create another graph or guess a migration.
func legacyGraph(ctx context.Context, tx *sql.Tx, sourceID string) (bool, error) {
	var found bool
	e := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM campaign_sources c
 WHERE c.revision=(SELECT max(v.revision) FROM campaign_sources v WHERE v.id=c.id)
 AND json_extract(c.body,'$.origin') IS NULL
 AND EXISTS(SELECT 1 FROM json_each(c.body,'$.links') l
 JOIN reviewed_draft_set_outputs o ON o.native_id=json_extract(l.value,'$.projectId')
 AND (o.kind IN ('article','book'))=(COALESCE(json_extract(l.value,'$.scope'),'')='block')
 JOIN reviewed_draft_sets d ON d.id=o.set_id
 WHERE o.tracked=1 AND o.deleted=0 AND d.source_id=?))`, sourceID).Scan(&found)
	return found, e
}

// Resolve native output identity, not name, copied caption or title. A
// legacy/untracked receipt is never promoted into canonical lineage.
func (r Repository) nativeOrigin(ctx context.Context, tx *sql.Tx, id string, document bool) (string, error) {
	var table bool
	if e := tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='reviewed_draft_set_outputs')").Scan(&table); e != nil {
		return "", e
	}
	if !table {
		return "", ErrMissing
	}
	rows, e := tx.QueryContext(ctx, `SELECT set_id,tracked FROM reviewed_draft_set_outputs WHERE native_id=? AND deleted=0 AND (kind IN ('article','book'))=? LIMIT 2`, id, document)
	if e != nil {
		return "", e
	}
	defer rows.Close()
	var setID string
	var tracked bool
	if !rows.Next() {
		if e = rows.Err(); e != nil {
			return "", e
		}
		return "", ErrMissing
	}
	if e = rows.Scan(&setID, &tracked); e != nil {
		return "", e
	}
	if !tracked || rows.Next() {
		return "", core.ErrConflict
	}
	if e = rows.Err(); e != nil {
		return "", e
	}
	return setID, nil
}
func exactOutput(m sets.Manifest, id string, document bool, rev int64) bool {
	for _, o := range m.Outputs {
		if o.ID == id && draft.IsDocument(o.Kind) == document && (o.State == "current" || o.State == "stale") && o.CurrentRevision != nil && *o.CurrentRevision == rev {
			return true
		}
	}
	return false
}
func (r Repository) checkOrigin(ctx context.Context, tx *sql.Tx, sourceID, originID string, targets []Target) (*DraftSetOrigin, error) {
	if originID == "" {
		for _, t := range targets {
			_, e := r.nativeOrigin(ctx, tx, t.ProjectID, t.Scope == "block")
			if e == nil || errors.Is(e, core.ErrConflict) {
				return nil, core.ErrConflict
			}
			if !errors.Is(e, ErrMissing) {
				return nil, e
			}
		}
		return nil, nil
	}
	m, e := r.manifest(ctx, tx, originID)
	if e != nil {
		return nil, e
	}
	origin := originFrom(m)
	if sourceID != origin.SourceID {
		return nil, core.ErrConflict
	}
	if old, e := legacyGraph(ctx, tx, origin.SourceID); e != nil {
		return nil, e
	} else if old {
		return nil, core.ErrConflict
	}

	for _, t := range targets {
		document := t.Scope == "block"
		nativeSet, e := r.nativeOrigin(ctx, tx, t.ProjectID, document)
		if e != nil {
			return nil, e
		}
		if nativeSet != originID || !exactOutput(m, t.ProjectID, document, t.ProjectRevision) {
			return nil, core.ErrConflict
		}
	}
	return &origin, nil
}
func (r Repository) verifyOrigin(ctx context.Context, tx *sql.Tx, v Record) error {
	if v.Origin == nil {
		return nil
	}
	m, e := r.manifest(ctx, tx, v.Origin.DraftSetID)
	if e != nil {
		return e
	}
	actual := originFrom(m)
	if actual != *v.Origin || actual.SourceID != v.Source.ID {
		return ErrMissing
	}
	return nil
}

// OriginForTarget allows either native editor to reopen the same reviewed
// source. New reviewed revisions of the same stable source discover the
// original controlled graph, without silently adding/updating links.
func (r Repository) OriginForTarget(ctx context.Context, id string, document bool) (OriginLookup, error) {
	tx, e := r.db.BeginTx(ctx, nil)
	if e != nil {
		return OriginLookup{}, e
	}
	defer tx.Rollback()
	var rev int64
	if document {
		a, e := r.document(ctx, tx, id)
		if e != nil {
			return OriginLookup{}, e
		}
		rev = a.Revision
	} else {
		p, e := r.project(ctx, tx, id)
		if e != nil {
			return OriginLookup{}, e
		}
		rev = p.Revision
	}
	setID, e := r.nativeOrigin(ctx, tx, id, document)
	if e != nil {
		return OriginLookup{}, e
	}
	m, e := r.manifest(ctx, tx, setID)
	if e != nil {
		return OriginLookup{}, e
	}
	if !exactOutput(m, id, document, rev) {
		return OriginLookup{}, ErrMissing
	}
	out := OriginLookup{Origin: originFrom(m)}
	// Distinguish absence from unauthorized/removed linked output. The
	// existing graph must not be silently replaced when reads fail closed.
	var exists bool
	if e = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM campaign_sources WHERE id=?)", out.Origin.SourceID).Scan(&exists); e != nil {
		return OriginLookup{}, e
	}
	if old, e := legacyGraph(ctx, tx, out.Origin.SourceID); e != nil {
		return OriginLookup{}, e
	} else if old {
		return OriginLookup{}, core.ErrConflict
	}
	if exists {
		current, e := r.read(ctx, tx, out.Origin.SourceID)
		if e != nil {
			return OriginLookup{}, e
		}
		if current.Origin == nil || current.Origin.SourceID != out.Origin.SourceID {
			return OriginLookup{}, core.ErrConflict
		}
		out.CampaignID = current.Source.ID
		out.ControlledOrigin = current.Origin
	}
	return out, tx.Commit()
}
