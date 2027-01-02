package campaigndb

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	core "github.com/elcomware/verso/internal/domain/campaign"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

var ErrApplyAccess = errors.New("draft correction unavailable")

type ApplyRequest struct {
	RequestID       string `json:"requestId"`
	LinkID          string `json:"linkId"`
	SourceRevision  int64  `json:"sourceRevision"`
	ProjectRevision int64  `json:"projectRevision"`
}
type ApplyReceipt struct {
	Request     ApplyRequest `json:"request"`
	SourceID    string       `json:"sourceId"`
	ProjectID   string       `json:"projectId"`
	PageID      string       `json:"pageId"`
	Field       string       `json:"field"`
	Locale      string       `json:"locale"`
	Before      string       `json:"before"`
	After       string       `json:"after"`
	NewRevision int64        `json:"newRevision"`
	AppliedAt   time.Time    `json:"appliedAt"`
}

func loadApplication(ctx context.Context, tx *sql.Tx, key string) (ApplyReceipt, error) {
	var r ApplyReceipt
	var body []byte
	e := tx.QueryRowContext(ctx, "SELECT body FROM campaign_applications WHERE request_id=?", key).Scan(&body)
	if e != nil {
		return r, e
	}
	if json.Unmarshal(body, &r) != nil || r.Request.RequestID != key {
		return r, ErrMissing
	}
	return r, nil
}

// Apply receipts evolve only the current link projection. Historical source rows
// remain immutable and a manual native edit after application remains stale.
func (r Repository) projectApplications(ctx context.Context, tx *sql.Tx, v *Record) error {
	for i, l := range v.Links {
		var key string
		e := tx.QueryRowContext(ctx, `SELECT request_id FROM campaign_applications WHERE source_id=? AND link_id=? AND source_revision<=? ORDER BY source_revision DESC LIMIT 1`, v.Source.ID, l.ID, v.Source.Revision).Scan(&key)
		if errors.Is(e, sql.ErrNoRows) {
			continue
		}
		if e != nil {
			return e
		}
		a, e := loadApplication(ctx, tx, key)
		if e != nil {
			return e
		}
		if a.SourceID != v.Source.ID || a.Request.LinkID != l.ID || a.ProjectID != l.ProjectID || a.PageID != l.UnitID || a.Field != l.Field || a.Locale != l.Locale || a.NewRevision != a.Request.ProjectRevision+1 {
			return ErrMissing
		}
		v.Applications = append(v.Applications, a)
		var inverseKey string
		e = tx.QueryRowContext(ctx, "SELECT request_id FROM campaign_application_undos WHERE application_id=?", a.Request.RequestID).Scan(&inverseKey)
		if e == nil {
			inverse, err := loadUndo(ctx, tx, inverseKey)
			if err != nil {
				return err
			}
			if inverse.Request.ApplicationID != a.Request.RequestID || inverse.SourceID != a.SourceID || inverse.ProjectID != a.ProjectID {
				return ErrMissing
			}
			v.Undos = append(v.Undos, inverse)
		} else if !errors.Is(e, sql.ErrNoRows) {
			return e
		}

		if a.Request.SourceRevision > l.SourceRevision {
			v.Links[i].SourceRevision = a.Request.SourceRevision
			v.Links[i].ProjectRevision = a.NewRevision
		}
	}
	return nil
}

func nativeField(p *project.Project, l core.Link) (*string, error) {
	if (l.Scope != "" && l.Scope != "page") || l.Override || l.FrozenReleaseID != "" || p.Category() != l.Format {
		return nil, core.ErrConflict
	}
	switch p.Category() {
	case "poster", "carousel", "infographic", "diagram":
	default:
		return nil, core.ErrConflict
	}
	d, e := size(p.Format)
	if e != nil || l.Size == nil || *d != *l.Size {
		return nil, core.ErrConflict
	}
	if len(p.ApprovedCopy) > 0 {
		return nil, core.ErrConflict
	}
	page := pageByID(*p, l.UnitID)
	if page == nil {
		return nil, ErrMissing
	}
	// Reject ambiguous richer or detached representations. Plain base copy in
	// the exact locale/size only; no caption, narration or alt application.
	for _, langs := range page.CopyOverrides {
		if _, ok := langs[l.Locale][l.Field]; ok {
			return nil, core.ErrConflict
		}
	}
	bound := false
	for _, layer := range page.Layers {
		if layer.Field != l.Field {
			continue
		}
		bound = true
		if layer.Kind != "text" || layer.Locked || layer.Hidden || layer.HiddenBy != "" || len(layer.Runs[l.Locale]) > 0 {
			return nil, core.ErrConflict
		}
	}
	if len(page.Layers) > 0 && !bound {
		return nil, core.ErrConflict
	}
	c := &page.EN
	if l.Locale == "fr" {
		c = &page.FR
	} else if l.Locale != "en" {
		return nil, core.ErrInvalid
	}
	switch l.Field {
	case "title":
		return &c.Title, nil
	case "label":
		return &c.Label, nil
	case "body":
		return &c.Body, nil
	case "footer":
		return &c.Footer, nil
	}
	return nil, core.ErrConflict
}

func hasDelivery(ctx context.Context, tx *sql.Tx, id string) (bool, error) {
	// First slice is strictly unbound drafts. A pending or historical linked
	// approval, or an immutable local album, is withheld instead of changing
	// delivery state or suggesting a mutation of frozen output.
	for _, table := range []string{"delivery_approvals", "manual_album_artifacts"} {
		var exists, found bool
		e := tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?)", table).Scan(&exists)
		if e != nil {
			return false, e
		}
		if !exists {
			continue
		}
		e = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM "+table+" WHERE project_id=?)", id).Scan(&found)
		if e != nil {
			return false, e
		}
		if found {
			return true, nil
		}
	}
	return false, nil
}

func (r Repository) Apply(ctx context.Context, id string, in ApplyRequest, rules plans.Rules) (ApplyReceipt, error) {
	var out ApplyReceipt
	if !project.ValidID(id) || !project.ValidID(in.RequestID) || !project.ValidID(in.LinkID) || in.SourceRevision < 2 || in.ProjectRevision < 1 || in.ProjectRevision >= 9007199254740991 || in.SourceRevision > 9007199254740991 {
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
	var link *core.Link
	for i := range v.Links {
		if v.Links[i].ID == in.LinkID {
			link = &v.Links[i]
			break
		}
	}
	if link == nil {
		return out, ErrMissing
	}
	if link.Scope == "block" {
		return out, core.ErrConflict
	}
	p, e := r.project(ctx, tx, link.ProjectID)
	if e != nil {
		return out, e
	}
	if !planAllows(rules, p) {
		return out, ErrApplyAccess
	}
	old, e := loadApplication(ctx, tx, in.RequestID)
	if e == nil {
		if old.SourceID != id || old.Request != in {
			return out, core.ErrConflict
		}
		return old, tx.Commit()
	}
	if !errors.Is(e, sql.ErrNoRows) {
		return out, e
	}
	if _, e = loadUndo(ctx, tx, in.RequestID); e == nil {
		return out, core.ErrConflict
	} else if !errors.Is(e, sql.ErrNoRows) {
		return out, e
	}
	now := time.Now().UTC()
	next, impact, e := r.prepareApply(ctx, tx, v, *link, p, in.SourceRevision, in.ProjectRevision, now)
	if e != nil {
		return out, e
	}
	out = ApplyReceipt{Request: in, SourceID: id, ProjectID: p.ID, PageID: link.UnitID, Field: link.Field, Locale: link.Locale, Before: impact.Before, After: impact.After, NewRevision: next.Revision, AppliedAt: now}
	body, e := json.Marshal(out)
	if e != nil {
		return ApplyReceipt{}, e
	}
	if e = sqlite.UpdatePreparedProject(ctx, tx, next, in.ProjectRevision); e != nil {
		return ApplyReceipt{}, e
	}
	result, e := tx.ExecContext(ctx, `INSERT INTO campaign_applications(request_id,source_id,link_id,source_revision,body) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING`, in.RequestID, id, in.LinkID, in.SourceRevision, body)
	if e != nil {
		return ApplyReceipt{}, e
	}
	n, e := result.RowsAffected()
	if e != nil {
		return ApplyReceipt{}, e
	}
	if n != 1 {
		return ApplyReceipt{}, core.ErrConflict
	}
	if e = tx.Commit(); e != nil {
		return ApplyReceipt{}, e
	}
	return out, nil
}

func (r Repository) prepareApply(ctx context.Context, tx *sql.Tx, v Record, l core.Link, p project.Project, sourceRevision, projectRevision int64, now time.Time) (project.Project, core.Impact, error) {
	// Compare persisted impact, not client values. Current source and native
	// revision must be exact and the link must not already be applied.
	if v.Source.Revision != sourceRevision || p.Revision != projectRevision || l.ProjectRevision != p.Revision || l.SourceRevision != sourceRevision-1 {
		return project.Project{}, core.Impact{}, core.ErrConflict
	}
	var impact *core.Impact
	for i := range v.Impacts {
		if v.Impacts[i].LinkID == l.ID {
			impact = &v.Impacts[i]
			break
		}
	}
	if impact == nil || core.CheckReview(*impact, v.Source.Revision, p.Revision) != nil {
		return project.Project{}, core.Impact{}, core.ErrConflict
	}
	value, e := nativeField(&p, l)
	if e != nil {
		return project.Project{}, core.Impact{}, e
	}
	if *value != impact.Before || impact.Before == impact.After {
		return project.Project{}, core.Impact{}, core.ErrConflict
	}
	bound, e := hasDelivery(ctx, tx, p.ID)
	if e != nil {
		return project.Project{}, core.Impact{}, e
	}
	if bound {
		return project.Project{}, core.Impact{}, core.ErrConflict
	}
	// Preserve owner authority and ordinary native validation/serialization/CAS.
	current := p
	*value = impact.After
	now = now.UTC()
	next, e := projectsync.PrepareExistingProject(p, current, r.owner, now)
	if e != nil {
		return project.Project{}, core.Impact{}, e
	}
	if raw, e := json.Marshal(next); e != nil || len(raw) > project.MaxBytes {
		return project.Project{}, core.Impact{}, project.ErrInvalid
	}
	return next, *impact, nil
}
