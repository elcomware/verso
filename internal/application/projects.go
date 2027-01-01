// Package application coordinates project use cases through the domain and ports.
package application

import (
	"context"
	"github.com/elcomware/verso/internal/ports/projectsync"
	"time"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports"
)

var _ ports.Projects = ProjectService{}

type ProjectService struct {
	Owner bool
	Repo  ports.ProjectStore
	Now   func() time.Time
}

func (s ProjectService) List(ctx context.Context) ([]project.Summary, error) {
	rows, err := s.Repo.All(ctx)
	if err != nil || s.Owner {
		return rows, err
	}
	var hidden map[string]bool
	if index, ok := s.Repo.(interface {
		RestrictedIDs(context.Context) (map[string]bool, error)
	}); ok {
		hidden, err = index.RestrictedIDs(ctx)
		if err != nil {
			return nil, err
		}
	}
	visible := rows[:0]
	for _, r := range rows {
		if !hidden[r.ID] && !(project.Project{Name: r.Name}).PrivateOwner() {
			visible = append(visible, r)
		}
	}
	return visible, nil
}
func (s ProjectService) Load(ctx context.Context, id string) (project.Project, error) {
	if !project.ValidID(id) {
		return project.Project{}, project.ErrInvalid
	}
	p, err := s.Repo.Get(ctx, id)
	if err != nil {
		return project.Project{}, err
	}
	if p.PrivateOwner() && !s.Owner {
		return project.Project{}, projectsync.ErrAccess
	}
	if p.ID != id || p.Validate() != nil {
		return project.Project{}, project.ErrInvalid
	}
	return p, nil
}

// PrepareNewProject shares the native revision-zero validation with scoped
// compound creation. It never writes or authorizes an existing document.
func PrepareNewProject(p project.Project, owner bool, now time.Time) (project.Project, error) {
	if p.Revision != 0 {
		return project.Project{}, project.ErrConflict
	}
	if err := p.Validate(); err != nil {
		return project.Project{}, err
	}
	if p.PrivateOwner() {
		if !owner {
			return project.Project{}, projectsync.ErrAccess
		}
		p.OwnerRestricted = true
	}
	p.Revision = 1
	p.Updated = now.UTC()
	return p, nil
}
func (s ProjectService) Save(ctx context.Context, p project.Project) (project.Summary, error) {
	if p.Revision == 0 {
		next, err := PrepareNewProject(p, s.Owner, s.Now())
		if err != nil {
			return project.Summary{}, err
		}
		if err = s.Repo.Put(ctx, next, 0); err != nil {
			return project.Summary{}, err
		}
		return project.Summary{ContentType: next.Category(), Format: next.Format, ID: next.ID, Name: next.Name, Revision: next.Revision, Updated: next.Updated}, nil
	}

	if err := p.Validate(); err != nil {
		return project.Summary{}, err
	}
	old, err := s.Repo.Get(ctx, p.ID)
	if err != nil {
		return project.Summary{}, err
	}
	next, err := PrepareExistingProject(p, old, s.Owner, s.Now())
	if err != nil {
		return project.Summary{}, err
	}
	if err = s.Repo.Put(ctx, next, p.Revision); err != nil {
		return project.Summary{}, err
	}
	return project.Summary{ContentType: next.Category(), Format: next.Format, ID: next.ID, Name: next.Name, Revision: next.Revision, Updated: next.Updated}, nil
}

// PrepareExistingProject is shared with a transaction-bound native correction.
// The caller supplies the current saved project; persistence must still CAS.
func PrepareExistingProject(p, old project.Project, owner bool, now time.Time) (project.Project, error) {
	if p.Validate() != nil {
		return project.Project{}, project.ErrInvalid
	}
	if old.ID != p.ID {
		return project.Project{}, project.ErrConflict
	}
	if old.PrivateOwner() {
		p.OwnerRestricted = true
	}
	if p.PrivateOwner() {
		if !owner {
			return project.Project{}, projectsync.ErrAccess
		}
		p.OwnerRestricted = true
	}
	if p.Revision <= 0 || old.Revision != p.Revision {
		return project.Project{}, project.ErrConflict
	}
	p.Revision++
	p.Updated = now.UTC()
	return p, nil
}

func (s ProjectService) Delete(ctx context.Context, id string, v int64) error {
	if !project.ValidID(id) || v < 1 {
		return project.ErrInvalid
	}
	if !s.Owner {
		if _, err := s.Load(ctx, id); err != nil {
			return err
		}
	}
	return s.Repo.Remove(ctx, id, v)
}
