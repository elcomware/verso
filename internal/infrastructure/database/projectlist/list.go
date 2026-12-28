// Package projectlist shares the native and hosted library projection. The
// cache is revision-bound, so an older editor can still save these projects.
package projectlist

import (
	"context"
	"database/sql"
	"encoding/json"
	"sort"
	"time"

	"github.com/elcomware/verso/internal/domain/project"
)

// readMetadata skips embedded photos, fonts and text. It is used only once
// for an unindexed revision, including files created before contentType.
func readMetadata(raw []byte, row *project.Summary) {
	var doc struct {
		ContentType  string
		VideoProject bool
		Format       string
		Pages        []struct {
			Edition string
			Timing  *struct{ Source *struct{} }
			Layers  []struct{ ID, Name, EN string }
		}
	}
	if len(raw) > project.MaxBytes || json.Unmarshal(raw, &doc) != nil {
		return // Preserve the existing list entry so a damaged file is still visible.
	}
	p := project.Project{ContentType: doc.ContentType, VideoProject: doc.VideoProject}
	for i, v := range doc.Pages {
		g := project.Page{Edition: v.Edition}
		if v.Timing != nil && v.Timing.Source != nil {
			g.Timing = &project.Timing{Source: &project.VideoSource{}}
		}
		if i == 0 {
			for _, l := range v.Layers {
				g.Layers = append(g.Layers, project.Layer{ID: l.ID, Name: l.Name, EN: l.EN})
			}
		}
		p.Pages = append(p.Pages, g)
	}
	row.ContentType, row.Format = p.Category(), doc.Format
}

// Read accepts a store-specific, workspace-scoped join and a conditional
// metadata upsert. Sort summaries in memory so the database never sorts a
// collection of full-size, unindexed documents.
func Read(ctx context.Context, db *sql.DB, query, upsert string, args ...any) ([]project.Summary, error) {
	rows, err := db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []project.Summary{}
	var missing []int
	for rows.Next() {
		var row project.Summary
		var updated int64
		var raw sql.RawBytes
		if err = rows.Scan(&row.ID, &row.Name, &row.Revision, &updated, &row.Format, &row.ContentType, &raw); err != nil {
			return nil, err
		}
		row.Updated = time.UnixMilli(updated).UTC()
		if len(raw) > 0 {
			readMetadata(raw, &row)
			if row.Format != "" {
				missing = append(missing, len(out))
			}
		}
		out = append(out, row)
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	if len(missing) > 0 {
		tx, err := db.BeginTx(ctx, nil)
		if err != nil {
			return nil, err
		}
		defer tx.Rollback()
		for _, j := range missing {
			r := out[j]
			bind := append([]any{r.Format, r.ContentType, r.ID, r.Revision}, args...)
			if _, err = tx.ExecContext(ctx, upsert, bind...); err != nil {
				return nil, err
			}
		}
		if err = tx.Commit(); err != nil {
			return nil, err
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Updated.Equal(out[j].Updated) {
			return out[i].ID < out[j].ID
		}
		return out[i].Updated.After(out[j].Updated)
	})
	return out, nil
}
