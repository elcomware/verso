package campaigndb

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"github.com/elcomware/verso/internal/application"
	core "github.com/elcomware/verso/internal/domain/campaign"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
)

type UndoRequest struct {
	RequestID       string `json:"requestId"`
	ApplicationID   string `json:"applicationId"`
	SourceRevision  int64  `json:"sourceRevision"`
	ProjectRevision int64  `json:"projectRevision"`
}
type UndoReceipt struct {
	Request     UndoRequest `json:"request"`
	SourceID    string      `json:"sourceId"`
	ProjectID   string      `json:"projectId"`
	PageID      string      `json:"pageId"`
	Field       string      `json:"field"`
	Locale      string      `json:"locale"`
	Before      string      `json:"before"`
	After       string      `json:"after"`
	NewRevision int64       `json:"newRevision"`
	AppliedAt   time.Time   `json:"appliedAt"`
}

func loadUndo(ctx context.Context, tx *sql.Tx, id string) (UndoReceipt, error) {
	var v UndoReceipt
	var body []byte
	e := tx.QueryRowContext(ctx, "SELECT body FROM campaign_application_undos WHERE request_id=?", id).Scan(&body)
	if e != nil {
		return v, e
	}
	if json.Unmarshal(body, &v) != nil || v.Request.RequestID != id {
		return v, ErrMissing
	}
	return v, nil
}

func (r Repository) Undo(ctx context.Context, id string, in UndoRequest, rules plans.Rules) (UndoReceipt, error) {
	var out UndoReceipt
	if !project.ValidID(id) || !project.ValidID(in.RequestID) || !project.ValidID(in.ApplicationID) || in.RequestID == in.ApplicationID || in.SourceRevision < 2 || in.SourceRevision > 9007199254740991 || in.ProjectRevision < 1 || in.ProjectRevision >= 9007199254740991 {
		return out, core.ErrInvalid
	}
	tx, e := r.db.BeginTx(ctx, nil)
	if e != nil {
		return out, e
	}
	defer tx.Rollback()
	v, e := r.read(ctx, tx, id)
	if e != nil {
		return out, e
	}
	a, e := loadApplication(ctx, tx, in.ApplicationID)
	if errors.Is(e, sql.ErrNoRows) {
		return out, ErrMissing
	}
	if e != nil {
		return out, e
	}
	if a.SourceID != id {
		return out, ErrMissing
	}
	var link *core.Link
	for i := range v.Links {
		if v.Links[i].ID == a.Request.LinkID {
			link = &v.Links[i]
			break
		}
	}
	if link == nil || link.ProjectID != a.ProjectID || link.UnitID != a.PageID || link.Locale != a.Locale || link.Field != a.Field {
		return out, ErrMissing
	}
	p, e := r.project(ctx, tx, link.ProjectID)
	if e != nil {
		return out, e
	}
	if !rules.Enabled("wizard") || !rules.Enabled("create."+p.Category()) || len(p.Pages) > rules["pages"] {
		return out, ErrApplyAccess
	}
	old, e := loadUndo(ctx, tx, in.RequestID)
	if e == nil {
		if old.SourceID != id || old.Request != in {
			return out, core.ErrConflict
		}
		return old, tx.Commit()
	}
	if !errors.Is(e, sql.ErrNoRows) {
		return out, e
	}
	if _, e = loadApplication(ctx, tx, in.RequestID); e == nil {
		return out, core.ErrConflict
	} else if !errors.Is(e, sql.ErrNoRows) {
		return out, e
	}
	var used bool
	if e = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM campaign_application_undos WHERE application_id=?)", in.ApplicationID).Scan(&used); e != nil {
		return out, e
	}
	if used || v.Source.Revision != in.SourceRevision || a.Request.SourceRevision != in.SourceRevision || link.SourceRevision != in.SourceRevision || a.NewRevision != in.ProjectRevision || p.Revision != in.ProjectRevision || link.ProjectRevision != in.ProjectRevision {
		return out, core.ErrConflict
	}
	value, e := nativeField(&p, *link)
	if e != nil {
		return out, e
	}
	if *value != a.After {
		return out, core.ErrConflict
	}
	bound, e := hasDelivery(ctx, tx, p.ID)
	if e != nil {
		return out, e
	}
	if bound {
		return out, core.ErrConflict
	}
	current := p
	*value = a.Before
	now := time.Now().UTC()
	next, e := application.PrepareExistingProject(p, current, r.owner, now)
	if e != nil {
		return out, e
	}
	out = UndoReceipt{Request: in, SourceID: id, ProjectID: p.ID, PageID: a.PageID, Field: a.Field, Locale: a.Locale, Before: a.After, After: a.Before, NewRevision: next.Revision, AppliedAt: now}
	body, e := json.Marshal(out)
	if e != nil {
		return UndoReceipt{}, e
	}
	if e = sqlite.UpdatePreparedProject(ctx, tx, next, in.ProjectRevision); e != nil {
		return UndoReceipt{}, e
	}
	result, e := tx.ExecContext(ctx, "INSERT INTO campaign_application_undos(request_id,application_id,body) VALUES(?,?,?) ON CONFLICT DO NOTHING", in.RequestID, in.ApplicationID, body)
	if e != nil {
		return UndoReceipt{}, e
	}
	n, e := result.RowsAffected()
	if e != nil {
		return UndoReceipt{}, e
	}
	if n != 1 {
		return UndoReceipt{}, core.ErrConflict
	}
	if e = tx.Commit(); e != nil {
		return UndoReceipt{}, e
	}
	return out, nil
}
