package syncservice

import (
	"context"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func (s *Service) history(ctx context.Context, id string) (projectsync.History, projectsync.State, error) {
	if !project.ValidID(id) {
		return nil, projectsync.State{}, project.ErrInvalid
	}
	h, ok := s.Remote.(projectsync.History)
	if !ok || !s.available() {
		return nil, projectsync.State{}, project.ErrMissing
	}
	rows, err := s.Local.Changes(ctx, id)
	if err != nil {
		return nil, projectsync.State{}, err
	}
	v := rows[id]
	if !v.Enabled || v.Current < 1 {
		return nil, projectsync.State{}, project.ErrMissing
	}
	return h, v, nil
}
func (s *Service) Review(ctx context.Context, id string) (projectsync.Review, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	h, v, err := s.history(ctx, id)
	if err != nil {
		return projectsync.Review{}, err
	}
	vs, err := h.Versions(ctx, id)
	if err != nil {
		return projectsync.Review{}, err
	}
	if len(vs) == 0 || vs[0].Revision < v.Cloud {
		return projectsync.Review{}, project.ErrConflict
	}
	for i, e := range vs {
		if e.Revision <= 0 || e.Updated.IsZero() || e.Author == "" || i > 0 && e.Revision >= vs[i-1].Revision {
			return projectsync.Review{}, project.ErrInvalid
		}
	}
	return projectsync.Review{Local: v.Current, Cloud: vs[0].Revision, Dirty: v.Current != v.Local, Behind: vs[0].Revision > v.Cloud, Versions: vs}, nil
}
func checked(doc project.Project, id string, n int64, err error) (project.Project, error) {
	if err != nil {
		return project.Project{}, err
	}
	if doc.ID != id || doc.Revision != n {
		return project.Project{}, project.ErrConflict
	}
	if err = doc.Validate(); err != nil {
		return project.Project{}, err
	}
	return doc, nil
}
func (s *Service) Preview(ctx context.Context, id string, n int64) (project.Project, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	h, _, err := s.history(ctx, id)
	if err != nil {
		return project.Project{}, err
	}
	if n <= 0 {
		return project.Project{}, project.ErrInvalid
	}
	doc, err := h.Version(ctx, id, n)
	return checked(doc, id, n, err)
}

// No document arrives from the review dialog. Read both originals again and
// pin the user's decision to the revisions that were actually compared.
func (s *Service) Resolve(ctx context.Context, id string, d projectsync.Decision) (project.Project, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var empty project.Project
	h, v, err := s.history(ctx, id)
	if err != nil {
		return empty, err
	}
	if d.Local != v.Current || d.Cloud < v.Cloud {
		return empty, project.ErrConflict
	}
	if d.Revision < 1 || d.Revision > d.Cloud || d.Action != "both" && d.CopyID != "" {
		return empty, project.ErrInvalid
	}
	pending, behind := v.Current != v.Local, d.Cloud > v.Cloud
	rev := projectsync.Revision{ID: id, Revision: d.Cloud}
	var doc project.Project
	switch d.Action {
	case "both", "refresh":
		if !behind || pending != (d.Action == "both") || d.Revision != d.Cloud {
			return empty, project.ErrConflict
		}
		doc, err = s.Remote.Load(ctx, id)
		doc, err = checked(doc, id, d.Cloud, err)
		if err != nil {
			return empty, err
		}
		if pending {
			local, ok := s.Local.(projectsync.Brancher)
			if !ok || !project.ValidID(d.CopyID) || d.CopyID == id {
				return empty, project.ErrInvalid
			}
			_, err = local.Branch(ctx, rev, v, &doc, d.CopyID)
		} else {
			_, err = s.Local.Apply(ctx, rev, v, &doc, false)
		}
	case "replace", "restore":
		if d.Action == "replace" {
			if !behind || !pending || d.Revision != d.Cloud {
				return empty, project.ErrConflict
			}
			doc, err = s.Local.Get(ctx, id)
			doc, err = checked(doc, id, v.Current, err)
		} else {
			if pending || behind || d.Revision >= d.Cloud {
				return empty, project.ErrConflict
			}
			doc, err = h.Version(ctx, id, d.Revision)
			doc, err = checked(doc, id, d.Revision, err)
		}
		if err != nil {
			return empty, err
		}
		rev, err = s.Remote.Commit(ctx, id, d.Cloud, &doc)
		if err != nil {
			return empty, err
		}
		if rev.ID != id || rev.Deleted || rev.Revision != d.Cloud+1 {
			return empty, project.ErrConflict
		}
		if pending {
			err = s.Local.Acknowledge(ctx, id, v, rev.Revision)
		} else {
			_, err = s.Local.Apply(ctx, rev, v, &doc, false)
		}
	default:
		return empty, project.ErrInvalid
	}
	if err != nil {
		return empty, err
	}
	s.remember(id, projectsync.Synced)
	return s.Local.Get(ctx, id)
}
