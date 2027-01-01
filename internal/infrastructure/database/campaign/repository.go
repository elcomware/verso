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
	PageID          string `json:"pageId,omitempty"`
	Scope           string `json:"scope,omitempty"`
	LayerID         string `json:"layerId,omitempty"`
	BlockID         string `json:"blockId,omitempty"`
	Field           string `json:"field"`
	Locale          string `json:"locale"`
	FrozenReleaseID string `json:"frozenReleaseId,omitempty"`
}
type Record struct {
	Source       core.Snapshot     `json:"source"`
	Links        []core.Link       `json:"links"`
	Impacts      []core.Impact     `json:"impacts"`
	Fields       []FieldProjection `json:"fields,omitempty"`
	Origin       *DraftSetOrigin   `json:"origin,omitempty"`
	Undos        []UndoReceipt     `json:"undos,omitempty"`
	Applications []ApplyReceipt    `json:"applications,omitempty"`
	Actions      []LinkActions     `json:"actions,omitempty"`
}
type Repository struct {
	db       *sql.DB
	owner    bool
	articles bool
	video    bool
}

func Open(db *sql.DB, owner bool) (Repository, error) { return OpenScoped(db, owner, false, true) }
func OpenScoped(db *sql.DB, owner, articles, video bool) (Repository, error) {
	_, e := db.Exec(`CREATE TABLE IF NOT EXISTS campaign_sources (
  id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0), body BLOB NOT NULL,
  PRIMARY KEY(id,revision));
 CREATE TRIGGER IF NOT EXISTS immutable_campaign_source BEFORE UPDATE ON campaign_sources
 BEGIN SELECT RAISE(ABORT,'immutable campaign revision'); END;
 CREATE TRIGGER IF NOT EXISTS immutable_campaign_source_delete BEFORE DELETE ON campaign_sources
 BEGIN SELECT RAISE(ABORT,'immutable campaign revision'); END;
 CREATE TABLE IF NOT EXISTS campaign_applications (
  request_id TEXT PRIMARY KEY, source_id TEXT NOT NULL, link_id TEXT NOT NULL,
  source_revision INTEGER NOT NULL, body BLOB NOT NULL,
  UNIQUE(source_id,link_id,source_revision),
  FOREIGN KEY(source_id,source_revision) REFERENCES campaign_sources(id,revision));
 CREATE TRIGGER IF NOT EXISTS immutable_campaign_application BEFORE UPDATE ON campaign_applications
 BEGIN SELECT RAISE(ABORT,'immutable campaign application'); END;
 CREATE TRIGGER IF NOT EXISTS immutable_campaign_application_delete BEFORE DELETE ON campaign_applications
 BEGIN SELECT RAISE(ABORT,'immutable campaign application'); END;
 CREATE TABLE IF NOT EXISTS campaign_application_undos (
 request_id TEXT PRIMARY KEY, application_id TEXT UNIQUE NOT NULL, body BLOB NOT NULL,
 FOREIGN KEY(application_id) REFERENCES campaign_applications(request_id));
 CREATE TRIGGER IF NOT EXISTS immutable_campaign_application_undo BEFORE UPDATE ON campaign_application_undos
 BEGIN SELECT RAISE(ABORT,'immutable campaign application inverse'); END;
 CREATE TRIGGER IF NOT EXISTS immutable_campaign_application_undo_delete BEFORE DELETE ON campaign_application_undos
 BEGIN SELECT RAISE(ABORT,'immutable campaign application inverse'); END;`)
	return Repository{db, owner, articles, video}, e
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
func (r Repository) insert(ctx context.Context, tx *sql.Tx, v Record) error {
	v.Fields = nil
	v.Applications = nil
	v.Actions = nil
	v.Undos = nil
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
	return r.CreateWithOrigin(ctx, source, targets, "")
}
func (r Repository) CreateWithOrigin(ctx context.Context, source core.Snapshot, targets []Target, originID string) (Record, error) {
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
	origin, e := r.checkOrigin(ctx, tx, source.ID, originID, targets)
	if e != nil {
		return Record{}, e
	}
	v.Origin = origin
	// The core validates the complete source/link set even with no changed fact.
	next := source
	next.Revision = 2
	if _, e = core.PlanChange(source, next, v.Links); e != nil {
		return Record{}, e
	}
	if e = r.insert(ctx, tx, v); e != nil {
		return Record{}, e
	}
	if e = r.projectFields(ctx, tx, &v); e != nil {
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
	// Project the latest verified application without rewriting any source row.
	if e = r.projectApplications(ctx, tx, &v); e != nil {
		return v, e
	}
	// Recheck current accessible native targets and build a fresh projection;
	// never trust the stored body for the current native field value.
	if e = r.projectFields(ctx, tx, &v); e != nil {
		return Record{}, e
	}
	if e = r.verifyOrigin(ctx, tx, v); e != nil {
		return Record{}, e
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
	fields := map[string]FieldProjection{}
	for _, f := range old.Fields {
		fields[f.LinkID] = f
	}
	// Native source drift, locked text, missing field or non-draft
	// editorial state requires reconciliation, never a replacement edit.
	for i := range impact {
		f := fields[impact[i].LinkID]
		if impact[i].State == "frozen" && !f.FrozenVerified {
			impact[i].State = "conflict"
			impact[i].ReapprovalRequired = true
		} else if impact[i].State == "review" && (f.State != "current" || f.Locked) {
			impact[i].State = "conflict"
		}
	}
	v := Record{Source: source, Links: old.Links, Impacts: impact, Fields: old.Fields, Origin: old.Origin}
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
	return r.list(ctx, projectID, after, false)
}
func (r Repository) ListDocument(ctx context.Context, id, after string) (Page, error) {
	return r.list(ctx, id, after, true)
}
func (r Repository) list(ctx context.Context, projectID, after string, document bool) (Page, error) {
	if after != "" && !project.ValidID(after) {
		return Page{}, core.ErrInvalid
	}
	tx, e := r.db.BeginTx(ctx, nil)
	if e != nil {
		return Page{}, e
	}
	defer tx.Rollback()
	if document {
		_, e = r.document(ctx, tx, projectID)
	} else {
		_, e = r.project(ctx, tx, projectID)
	}
	if e != nil {
		return Page{}, e
	}
	page := Page{Items: []Summary{}}
	// Read batches; filter authorization before emitting results. Never expose
	// hidden IDs as cursors. Stable lexical ordering survives reloads.
	cursor := after
	for {
		rows, e := tx.QueryContext(ctx, `SELECT c.id FROM campaign_sources c
 WHERE c.revision=(SELECT max(v.revision) FROM campaign_sources v WHERE v.id=c.id)
 AND c.id>? AND EXISTS(SELECT 1 FROM json_each(c.body,'$.links') l WHERE json_extract(l.value,'$.projectId')=? AND (COALESCE(json_extract(l.value,'$.scope'),'')='block')=?)
 ORDER BY c.id LIMIT 64`, cursor, projectID, document)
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
