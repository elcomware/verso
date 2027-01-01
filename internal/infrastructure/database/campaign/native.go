package campaigndb

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"github.com/elcomware/verso/internal/domain/articles"
	core "github.com/elcomware/verso/internal/domain/campaign"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/infrastructure/database/editorial"
	editorialport "github.com/elcomware/verso/internal/ports/editorial"
)

// FieldProjection is transient current native data, not stored source
// content. Value is absent for a removed or unsupported field.
type FieldProjection struct {
	LinkID         string     `json:"linkId"`
	Revision       int64      `json:"revision"`
	State          string     `json:"state"`
	NativeStatus   string     `json:"nativeStatus"`
	Value          *string    `json:"value,omitempty"`
	Size           *core.Size `json:"size,omitempty"`
	Override       bool       `json:"override"`
	Locked         bool       `json:"locked"`
	FrozenVerified bool       `json:"frozenVerified"`
}

func (r Repository) document(ctx context.Context, tx *sql.Tx, id string) (articles.Article, error) {
	if !r.articles || !articles.ValidID(id) {
		return articles.Article{}, ErrMissing
	}
	var table bool
	if e := tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='articles')").Scan(&table); e != nil {
		return articles.Article{}, e
	}
	if !table {
		return articles.Article{}, ErrMissing
	}
	var rev int64
	var status string
	e := tx.QueryRowContext(ctx, "SELECT revision,status FROM articles WHERE id=? AND status!='deleted'", id).Scan(&rev, &status)
	if errors.Is(e, sql.ErrNoRows) {
		return articles.Article{}, ErrMissing
	}
	if e != nil {
		return articles.Article{}, e
	}
	a, e := editorial.LoadInTransaction(ctx, tx, id)
	if errors.Is(e, editorialport.ErrMissing) {
		return articles.Article{}, ErrMissing
	}
	if e != nil {
		return articles.Article{}, e
	}
	if a.ID != id || a.Revision != rev || a.Status != status || a.ValidateDraft() != nil {
		return articles.Article{}, ErrMissing
	}
	return a, nil
}
func kind(a articles.Article) string {
	if a.Kind == "" {
		return "article"
	}
	return a.Kind
}
func pageByID(p project.Project, id string) *project.Page {
	for i := range p.Pages {
		if p.Pages[i].ID == id {
			return &p.Pages[i]
		}
	}
	return nil
}
func copyField(page *project.Page, size, lang, field string) (string, bool, bool) {
	c := page.EN
	if lang == "fr" {
		c = page.FR
	}
	var text string
	switch field {
	case "title":
		text = c.Title
	case "label":
		text = c.Label
	case "body":
		text = c.Body
	case "footer":
		text = c.Footer
	case "caption":
		text = c.Caption
	case "alt":
		text = c.Alt
	default:
		return "", false, false
	}
	if word, ok := page.CopyOverrides[size][lang][field]; ok && word.Value != nil {
		return *word.Value, true, true
	}
	return text, false, true
}
func independentText(page *project.Page, id, locale string) (string, bool, bool) {
	for _, l := range page.Layers {
		if l.ID != id {
			continue
		}
		if l.Kind != "text" || l.Field != "" {
			return "", false, false
		}
		value := l.EN
		if locale == "fr" {
			value = l.FR
		}
		return value, l.Locked, strings.TrimSpace(value) != ""
	}
	return "", false, false
}
func blockText(a articles.Article, id string) (string, bool) {
	for _, b := range a.Blocks {
		if b.ID != id {
			continue
		}
		// Only actual editable heading/paragraph prose. Exclude media,
		// tables, formulas, page breaks, structural and private metadata.
		if b.Kind != "h1" && b.Kind != "h2" && b.Kind != "h3" && b.Kind != "paragraph" {
			return "", false
		}
		return b.Text, strings.TrimSpace(b.Text) != ""
	}
	return "", false
}
func frozen(ctx context.Context, tx *sql.Tx, id, projectID, pageID string, rev int64) (bool, error) {
	if id == "" {
		return false, nil
	}
	if !project.ValidID(id) {
		return false, core.ErrInvalid
	}
	var table bool
	if e := tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='delivery_approvals')").Scan(&table); e != nil {
		return false, e
	}
	if !table {
		return false, nil
	}
	var match bool
	e := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM delivery_approvals a JOIN deliveries d ON d.id=a.delivery
 WHERE a.delivery=? AND a.project_id=? AND a.approved_at IS NOT NULL
 AND json_extract(a.body,'$.projectId')=? AND json_extract(a.body,'$.pageId')=?
 AND json_extract(a.body,'$.revision')=? AND length(json_extract(a.body,'$.fingerprint'))=64 AND json_extract(a.body,'$.fingerprint') NOT GLOB '*[^0-9a-f]*')`, id, projectID, projectID, pageID, rev).Scan(&match)
	return match, e
}
func (r Repository) link(ctx context.Context, tx *sql.Tx, t Target) (core.Link, error) {
	if t.Locale != "en" && t.Locale != "fr" {
		return core.Link{}, core.ErrInvalid
	}
	l := core.Link{ID: t.ID, FactID: t.FactID, ProjectID: t.ProjectID, ProjectRevision: t.ProjectRevision, SourceRevision: 1, Field: t.Field, Locale: t.Locale, FrozenReleaseID: t.FrozenReleaseID}
	if t.Scope == "block" {
		if t.PageID != "" || t.LayerID != "" || !articles.ValidID(t.BlockID) || t.Field != "text" || t.FrozenReleaseID != "" {
			return core.Link{}, core.ErrInvalid
		}
		a, e := r.document(ctx, tx, t.ProjectID)
		if e != nil {
			return core.Link{}, e
		}
		if a.Revision != t.ProjectRevision || a.Status != "draft" {
			return core.Link{}, core.ErrConflict
		}
		if a.Locale != t.Locale {
			return core.Link{}, core.ErrInvalid
		}
		if _, ok := blockText(a, t.BlockID); !ok {
			return core.Link{}, ErrMissing
		}
		l.Scope = "block"
		l.UnitID = t.BlockID
		l.Format = kind(a)
		return l, nil
	}
	if t.BlockID != "" || !project.ValidID(t.PageID) {
		return core.Link{}, core.ErrInvalid
	}
	switch t.Scope {
	case "", "page":
		if t.LayerID != "" {
			return core.Link{}, core.ErrInvalid
		}
	case "layer":
		if !project.ValidID(t.LayerID) || t.Field != "text" {
			return core.Link{}, core.ErrInvalid
		}
	default:
		return core.Link{}, core.ErrInvalid
	}
	p, e := r.project(ctx, tx, t.ProjectID)
	if e != nil {
		return core.Link{}, e
	}
	if p.Revision != t.ProjectRevision {
		return core.Link{}, core.ErrConflict
	}
	if p.Category() == "video" && !r.video {
		return core.Link{}, ErrMissing
	}
	switch p.Category() {
	case "poster", "carousel", "infographic", "diagram", "video":
	default:
		return core.Link{}, core.ErrInvalid
	}
	page := pageByID(p, t.PageID)
	if page == nil {
		return core.Link{}, ErrMissing
	}
	dims, e := size(p.Format)
	if e != nil {
		return core.Link{}, e
	}
	l.Size = dims
	l.Format = p.Category()
	l.UnitID = page.ID
	if t.Scope == "layer" {
		if _, _, ok := independentText(page, t.LayerID, t.Locale); !ok {
			return core.Link{}, ErrMissing
		}
		l.Scope = "layer"
		l.UnitID = t.LayerID
		l.ParentPageID = page.ID
	} else {
		_, local, ok := copyField(page, p.Format, t.Locale, t.Field)
		if !ok {
			return core.Link{}, core.ErrInvalid
		}
		l.Override = local
		// Preserve legacy wire scope absence for old page links.
		l.Scope = t.Scope
	}
	if t.FrozenReleaseID != "" {
		match, e := frozen(ctx, tx, t.FrozenReleaseID, p.ID, page.ID, p.Revision)
		if e != nil {
			return core.Link{}, e
		}
		if !match {
			return core.Link{}, ErrMissing
		}
	}
	return l, nil
}
func (r Repository) projectFields(ctx context.Context, tx *sql.Tx, v *Record) error {
	v.Fields = []FieldProjection{}
	for _, l := range v.Links {
		f := FieldProjection{LinkID: l.ID, State: "missing"}
		if l.Scope == "block" {
			a, e := r.document(ctx, tx, l.ProjectID)
			if e != nil {
				return e
			}
			f.Revision = a.Revision
			f.NativeStatus = a.Status
			f.Locked = a.Status != "draft"
			if kind(a) == l.Format && a.Locale == l.Locale {
				if value, ok := blockText(a, l.UnitID); ok {
					f.Value = &value
				}
			}
		} else {
			p, e := r.project(ctx, tx, l.ProjectID)
			if e != nil {
				return e
			}
			if p.Category() == "video" && !r.video {
				return ErrMissing
			}
			f.NativeStatus = "saved"
			f.Revision = p.Revision
			f.Size, e = size(p.Format)
			if e != nil {
				return e
			}
			pageID := l.UnitID
			if l.Scope == "layer" {
				pageID = l.ParentPageID
			}
			if page := pageByID(p, pageID); page != nil && p.Category() == l.Format {
				if l.Scope == "layer" {
					value, locked, ok := independentText(page, l.UnitID, l.Locale)
					if ok {
						f.Value = &value
						f.Locked = locked
					}
				}
				if l.Scope == "" || l.Scope == "page" {
					value, local, ok := copyField(page, p.Format, l.Locale, l.Field)
					if ok {
						f.Value = &value
						f.Override = local
					}
				}
			}
			if l.FrozenReleaseID != "" {
				f.FrozenVerified, e = frozen(ctx, tx, l.FrozenReleaseID, p.ID, pageID, l.ProjectRevision)
				if e != nil {
					return e
				}
			}
		}
		if f.Value != nil {
			f.State = "current"
			if f.Revision != l.ProjectRevision {
				f.State = "stale"
			} else if f.Locked {
				f.State = "locked"
			}
		}
		v.Fields = append(v.Fields, f)
	}
	return nil
}
