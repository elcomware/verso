package projectsync

import (
	"context"
	"time"

	"github.com/elcomware/social-studio/internal/project"
)

type Version struct {
	Revision int64     `json:"revision"`
	Author   string    `json:"author"`
	Updated  time.Time `json:"updated"`
}
type History interface {
	Versions(context.Context, string) ([]Version, error)
	Version(context.Context, string, int64) (project.Project, error)
}
type brancher interface {
	Branch(context.Context, Revision, State, *project.Project, string) (string, error)
}

type Review struct {
	Local    int64     `json:"local"`
	Cloud    int64     `json:"cloud"`
	Dirty    bool      `json:"dirty"`
	Behind   bool      `json:"behind"`
	Versions []Version `json:"versions"`
}
type Decision struct {
	Action   string `json:"action"`
	Local    int64  `json:"local"`
	Cloud    int64  `json:"cloud"`
	Revision int64  `json:"revision"`
	CopyID   string `json:"copyId,omitempty"`
}

func (s *Service) history(ctx context.Context, id string) (History, State, error) {
	if !project.ValidID(id) {
		return nil, State{}, project.ErrInvalid
	}
	h, ok := s.Remote.(History)
	if !ok || !s.available() {
		return nil, State{}, project.ErrMissing
	}
	rows, err := s.Local.Changes(ctx, id)
	if err != nil {
		return nil, State{}, err
	}
	v := rows[id]
	if !v.Enabled || v.Current < 1 {
		return nil, State{}, project.ErrMissing
	}
	return h, v, nil
}
func (s *Service) Review(ctx context.Context, id string) (Review, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	h, v, err := s.history(ctx, id)
	if err != nil {
		return Review{}, err
	}
	vs, err := h.Versions(ctx, id)
	if err != nil {
		return Review{}, err
	}
	if len(vs) == 0 || vs[0].Revision < v.Cloud {
		return Review{}, project.ErrConflict
	}
	for i, e := range vs {
		if e.Revision <= 0 || e.Updated.IsZero() || e.Author == "" || i > 0 && e.Revision >= vs[i-1].Revision {
			return Review{}, project.ErrInvalid
		}
	}
	return Review{v.Current, vs[0].Revision, v.Current != v.Local, vs[0].Revision > v.Cloud, vs}, nil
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
func (s *Service) Resolve(ctx context.Context, id string, d Decision) (project.Project, error) {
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
	rev := Revision{ID: id, Revision: d.Cloud}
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
			local, ok := s.Local.(brancher)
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
	s.remember(id, Synced)
	return s.Local.Get(ctx, id)
}
