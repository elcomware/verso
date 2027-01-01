package campaigndb

import (
	"context"
	"errors"
	"time"

	core "github.com/elcomware/verso/internal/domain/campaign"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/domain/project"
)

type RevisionAction struct {
	SourceRevision  int64 `json:"sourceRevision"`
	ProjectRevision int64 `json:"projectRevision"`
}
type UndoAction struct {
	RevisionAction
	ApplicationID string `json:"applicationId"`
}
type LinkActions struct {
	LinkID string          `json:"linkId"`
	Apply  *RevisionAction `json:"apply,omitempty"`
	Undo   *UndoAction     `json:"undo,omitempty"`
}

func planAllows(rules plans.Rules, p project.Project) bool {
	return rules.Enabled("wizard") && rules.Enabled("create."+p.Category()) && len(p.Pages) <= rules["pages"]
}
func expectedDenial(e error) bool {
	return errors.Is(e, core.ErrInvalid) || errors.Is(e, core.ErrConflict) || errors.Is(e, project.ErrInvalid) || errors.Is(e, project.ErrConflict) || errors.Is(e, ErrMissing)
}

// The local host advertises only actual currently admissible actions. This
// dry-run reads and validates the same native preparation used by the write
// transaction. It performs no writes and grants no authority to the client.
func (r Repository) GetWithActions(ctx context.Context, id string, rules plans.Rules) (Record, error) {
	tx, e := r.db.BeginTx(ctx, nil)
	if e != nil {
		return Record{}, e
	}
	defer tx.Rollback()
	v, e := r.read(ctx, tx, id)
	if e != nil {
		return Record{}, e
	}
	for _, l := range v.Links {
		if l.Scope != "page" && l.Scope != "" {
			continue
		}
		p, e := r.project(ctx, tx, l.ProjectID)
		if e != nil {
			return Record{}, e
		}
		if !planAllows(rules, p) || p.Revision >= 9007199254740991 || v.Source.Revision < 2 {
			continue
		}
		action := LinkActions{LinkID: l.ID}
		now := time.Now().UTC()
		_, _, e = r.prepareApply(ctx, tx, v, l, p, v.Source.Revision, p.Revision, now)
		if e == nil {
			action.Apply = &RevisionAction{SourceRevision: v.Source.Revision, ProjectRevision: p.Revision}
		} else if !expectedDenial(e) {
			return Record{}, e
		}
		for _, a := range v.Applications {
			if a.Request.LinkID != l.ID {
				continue
			}
			// The helper can mutate a private loaded value (not the stored project).
			p, e = r.project(ctx, tx, l.ProjectID)
			if e != nil {
				return Record{}, e
			}
			_, e = r.prepareUndo(ctx, tx, v, l, p, a, v.Source.Revision, p.Revision, now)
			if e == nil {
				action.Undo = &UndoAction{RevisionAction: RevisionAction{SourceRevision: v.Source.Revision, ProjectRevision: p.Revision}, ApplicationID: a.Request.RequestID}
			} else if !expectedDenial(e) {
				return Record{}, e
			}
		}
		if action.Apply != nil || action.Undo != nil {
			v.Actions = append(v.Actions, action)
		}
	}
	return v, tx.Commit()
}
