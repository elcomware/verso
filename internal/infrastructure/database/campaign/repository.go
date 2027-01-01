// Package campaigndb stores controlled source revisions in the selected
// local SQLite workspace. No project, release, approval or delivery is changed.
package campaigndb

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"

	core "github.com/elcomware/verso/internal/domain/campaign"
	"github.com/elcomware/verso/internal/domain/project"
)

var ErrMissing = errors.New("campaign or target unavailable")

// Target is an explicit selection of an existing saved native field. The host
// derives current category, actual size, override and frozen identity; callers
// cannot submit those authority-bearing values.
type Target struct {
	ID              string `json:"id"`
	FactID          string `json:"factId"`
	ProjectID       string `json:"projectId"`
	ProjectRevision int64  `json:"projectRevision"`
	PageID          string `json:"pageId"`
	Field           string `json:"field"`
	Locale          string `json:"locale"`
	FrozenReleaseID string `json:"frozenReleaseId,omitempty"`
}
type Record struct {
	Source  core.Snapshot `json:"source"`
	Links   []core.Link   `json:"links"`
	Impacts []core.Impact `json:"impacts"`
}
type Repository struct {
	db    *sql.DB
	owner bool
}

func Open(db *sql.DB, owner bool) (Repository, error) {
	_, e := db.Exec(`CREATE TABLE IF NOT EXISTS campaign_sources (
  id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0), body BLOB NOT NULL,
  PRIMARY KEY(id,revision));
 CREATE TRIGGER IF NOT EXISTS immutable_campaign_source BEFORE UPDATE ON campaign_sources
 BEGIN SELECT RAISE(ABORT,'immutable campaign revision'); END;
 CREATE TRIGGER IF NOT EXISTS immutable_campaign_source_delete BEFORE DELETE ON campaign_sources
 BEGIN SELECT RAISE(ABORT,'immutable campaign revision'); END;`)
	return Repository{db, owner}, e
}
func (r Repository) project(ctx context.Context, tx *sql.Tx, id string) (project.Project, error) {
	var p project.Project
	var data []byte
	var rev int64
	if !project.ValidID(id) {
		return p, core.ErrInvalid
	}
	e := tx.QueryRowContext(ctx, "SELECT document,revision FROM projects WHERE id=?", id).Scan(&data, &rev)
	if errors.Is(e, sql.ErrNoRows) {
		return p, ErrMissing
	}
	if e != nil {
		return p, e
	}
	if json.Unmarshal(data, &p) != nil || p.ID != id || p.Revision != rev || p.Validate() != nil {
		return p, ErrMissing
	}
	if p.PrivateOwner() && !r.owner {
		return p, ErrMissing
	}
	return p, nil
}
func size(format string) (*core.Size, error) {
	presets := map[string][2]int{"portrait": {1080, 1350}, "square": {1080, 1080}, "story": {1080, 1920}, "wide": {1200, 630}, "landscape": {1920, 1080}, "pin": {1000, 1500}, "cover": {1584, 396}}
	if v, ok := presets[format]; ok {
		return &core.Size{Width: v[0], Height: v[1]}, nil
	}
	a, b, ok := strings.Cut(strings.TrimPrefix(format, "custom-"), "x")
	if !strings.HasPrefix(format, "custom-") || !ok {
		return nil, core.ErrInvalid
	}
	w, e := strconv.Atoi(a)
	h, f := strconv.Atoi(b)
	if e != nil || f != nil || fmt.Sprintf("custom-%dx%d", w, h) != format {
		return nil, core.ErrInvalid
	}
	// Actual p.Validate has checked the canonical format bounds.
	return &core.Size{Width: w, Height: h}, nil
}
func (r Repository) link(ctx context.Context, tx *sql.Tx, t Target) (core.Link, error) {
	p, e := r.project(ctx, tx, t.ProjectID)
	if e != nil {
		return core.Link{}, e
	}
	if p.Revision != t.ProjectRevision {
		return core.Link{}, core.ErrConflict
	}
	// First persisted slice permits real page copy fields only; no invented
	// stable narration/scene/Article block IDs, no mockup-specific text.
	switch p.Category() {
	case "poster", "carousel", "infographic", "diagram", "video":
	default:
		return core.Link{}, core.ErrInvalid
	}
	switch t.Field {
	case "title", "label", "body", "footer", "caption", "alt":
	default:
		return core.Link{}, core.ErrInvalid
	}
	if t.Locale != "en" && t.Locale != "fr" {
		return core.Link{}, core.ErrInvalid
	}
	var page *project.Page
	for i := range p.Pages {
		if p.Pages[i].ID == t.PageID {
			page = &p.Pages[i]
			break
		}
	}
	if page == nil {
		return core.Link{}, ErrMissing
	}
	dims, e := size(p.Format)
	if e != nil {
		return core.Link{}, e
	}
	_, local := page.CopyOverrides[p.Format][t.Locale][t.Field]
	if t.FrozenReleaseID != "" {
		if !project.ValidID(t.FrozenReleaseID) {
			return core.Link{}, core.ErrInvalid
		}
		var table bool
		if e = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='delivery_approvals')").Scan(&table); e != nil {
			return core.Link{}, e
		}
		if !table {
			return core.Link{}, ErrMissing
		}
		var match bool
		e = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM delivery_approvals a JOIN deliveries d ON d.id=a.delivery
  WHERE a.delivery=? AND a.project_id=? AND a.approved_at IS NOT NULL
  AND json_extract(a.body,'$.projectId')=? AND json_extract(a.body,'$.pageId')=?
  AND json_extract(a.body,'$.revision')=? AND length(json_extract(a.body,'$.fingerprint'))=64)`, t.FrozenReleaseID, p.ID, p.ID, page.ID, p.Revision).Scan(&match)
		if e != nil {
			return core.Link{}, e
		}
		if !match {
			return core.Link{}, ErrMissing
		}
	}
	return core.Link{ID: t.ID, FactID: t.FactID, ProjectID: p.ID, ProjectRevision: p.Revision, SourceRevision: 1, Format: p.Category(), UnitID: page.ID, Field: t.Field, Locale: t.Locale, Size: dims, Override: local, FrozenReleaseID: t.FrozenReleaseID}, nil
}
func (r Repository) insert(ctx context.Context, tx *sql.Tx, v Record) error {
	body, e := json.Marshal(v)
	if e != nil {
		return e
	}
	result, e := tx.ExecContext(ctx, "INSERT INTO campaign_sources(id,revision,body) VALUES(?,?,?) ON CONFLICT DO NOTHING", v.Source.ID, v.Source.Revision, body)
	if e != nil {
		return e
	}
	n, e := result.RowsAffected()
	if e != nil {
		return e
	}
	if n != 1 {
		return core.ErrConflict
	}
	return nil
}
func (r Repository) Create(ctx context.Context, source core.Snapshot, targets []Target) (Record, error) {
	if source.Revision != 1 || len(targets) < 1 || len(targets) > 256 {
		return Record{}, core.ErrInvalid
	}
	tx, e := r.db.BeginTx(ctx, nil)
	if e != nil {
		return Record{}, e
	}
	defer tx.Rollback()
	v := Record{Source: source, Links: []core.Link{}, Impacts: []core.Impact{}}
	for _, target := range targets {
		l, e := r.link(ctx, tx, target)
		if e != nil {
			return Record{}, e
		}
		v.Links = append(v.Links, l)
	}
	// The core validates the complete source/link set even with no changed fact.
	next := source
	next.Revision = 2
	if _, e = core.PlanChange(source, next, v.Links); e != nil {
		return Record{}, e
	}
	if e = r.insert(ctx, tx, v); e != nil {
		return Record{}, e
	}
	if e = tx.Commit(); e != nil {
		return Record{}, e
	}
	return v, nil
}
func (r Repository) read(ctx context.Context, tx *sql.Tx, id string) (Record, error) {
	var v Record
	var body []byte
	var revision int64
	if !project.ValidID(id) {
		return v, core.ErrInvalid
	}
	e := tx.QueryRowContext(ctx, "SELECT revision,body FROM campaign_sources WHERE id=? ORDER BY revision DESC LIMIT 1", id).Scan(&revision, &body)
	if errors.Is(e, sql.ErrNoRows) {
		return v, ErrMissing
	}
	if e != nil {
		return v, e
	}
	if json.Unmarshal(body, &v) != nil || v.Source.ID != id || v.Source.Revision != revision {
		return v, ErrMissing
	}
	// Recheck current scope even though the linked revision may be historical.
	// A removed/restricted project must not open its old campaign to a member.
	for _, l := range v.Links {
		if _, e = r.project(ctx, tx, l.ProjectID); e != nil {
			return Record{}, e
		}
	}
	return v, nil
}
func (r Repository) Get(ctx context.Context, id string) (Record, error) {
	tx, e := r.db.BeginTx(ctx, nil)
	if e != nil {
		return Record{}, e
	}
	defer tx.Rollback()
	v, e := r.read(ctx, tx, id)
	if e != nil {
		return Record{}, e
	}
	if e = tx.Commit(); e != nil {
		return Record{}, e
	}
	return v, nil
}
func (r Repository) Correct(ctx context.Context, source core.Snapshot) (Record, error) {
	tx, e := r.db.BeginTx(ctx, nil)
	if e != nil {
		return Record{}, e
	}
	defer tx.Rollback()
	old, e := r.read(ctx, tx, source.ID)
	if e != nil {
		return Record{}, e
	}
	impact, e := core.PlanChange(old.Source, source, old.Links)
	if e != nil {
		return Record{}, e
	}
	byID := map[string]core.Link{}
	for _, l := range old.Links {
		byID[l.ID] = l
	}
	// Never turn a changed saved target into a fresh proposal simply by reading
	// its latest revision; the creator must explicitly reconcile it later.
	for i := range impact {
		if impact[i].State != "review" {
			continue
		}
		l := byID[impact[i].LinkID]
		p, e := r.project(ctx, tx, l.ProjectID)
		if e != nil {
			return Record{}, e
		}
		if p.Revision != l.ProjectRevision {
			impact[i].State = "conflict"
		}
	}
	v := Record{Source: source, Links: old.Links, Impacts: impact}
	if e = r.insert(ctx, tx, v); e != nil {
		return Record{}, e
	}
	if e = tx.Commit(); e != nil {
		return Record{}, e
	}
	return v, nil
}

// List is a bounded private project-scoped index. The cursor is a visible
// campaign ID, not a hidden project's identity or a workspace selector.
type Summary struct {
	ID       string    `json:"id"`
	Revision int64     `json:"revision"`
	Fact     core.Fact `json:"fact"`
}
type Page struct {
	Items []Summary `json:"items"`
	Next  string    `json:"next,omitempty"`
}

func (r Repository) List(ctx context.Context, projectID, after string) (Page, error) {
	if after != "" && !project.ValidID(after) {
		return Page{}, core.ErrInvalid
	}
	tx, e := r.db.BeginTx(ctx, nil)
	if e != nil {
		return Page{}, e
	}
	defer tx.Rollback()
	if _, e = r.project(ctx, tx, projectID); e != nil {
		return Page{}, e
	}
	page := Page{Items: []Summary{}}
	// Read batches; filter authorization before emitting results. Never expose
	// hidden IDs as cursors. Stable lexical ordering survives reloads.
	cursor := after
	for {
		rows, e := tx.QueryContext(ctx, `SELECT c.id FROM campaign_sources c
 WHERE c.revision=(SELECT max(v.revision) FROM campaign_sources v WHERE v.id=c.id)
 AND c.id>? AND EXISTS(SELECT 1 FROM json_each(c.body,'$.links') l WHERE json_extract(l.value,'$.projectId')=?)
 ORDER BY c.id LIMIT 64`, cursor, projectID)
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
			v, e := r.read(ctx, tx, id)
			if errors.Is(e, ErrMissing) {
				continue
			}
			if e != nil {
				return Page{}, e
			}
			if len(v.Source.Facts) == 0 {
				return Page{}, ErrMissing
			}
			if len(page.Items) == 30 {
				page.Next = page.Items[len(page.Items)-1].ID
				return page, tx.Commit()
			}
			page.Items = append(page.Items, Summary{v.Source.ID, v.Source.Revision, v.Source.Facts[0]})
		}
		if len(ids) < 64 {
			break
		}
	}
	return page, tx.Commit()
}
