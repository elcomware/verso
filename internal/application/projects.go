// Package application coordinates project use cases through the domain and ports.
package application

import (
	"context"
	"time"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports"
)

var _ ports.Projects = ProjectService{}

type ProjectService struct {
	Repo ports.ProjectStore
	Now  func() time.Time
}

func (s ProjectService) List(ctx context.Context) ([]project.Summary, error) { return s.Repo.All(ctx) }
func (s ProjectService) Load(ctx context.Context, id string) (project.Project, error) {
	if !project.ValidID(id) {
		return project.Project{}, project.ErrInvalid
	}
	p, err := s.Repo.Get(ctx, id)
	if err != nil {
		return project.Project{}, err
	}
	if p.ID != id || p.Validate() != nil {
		return project.Project{}, project.ErrInvalid
	}
	return p, nil
}
func (s ProjectService) Save(ctx context.Context, p project.Project) (project.Summary, error) {
	if err := p.Validate(); err != nil {
		return project.Summary{}, err
	}
	expected := p.Revision
	p.Revision++
	p.Updated = s.Now().UTC()
	if err := s.Repo.Put(ctx, p, expected); err != nil {
		return project.Summary{}, err
	}
	return project.Summary{ContentType: p.Category(), Format: p.Format, ID: p.ID, Name: p.Name, Revision: p.Revision, Updated: p.Updated}, nil
}
func (s ProjectService) Delete(ctx context.Context, id string, v int64) error {
	if !project.ValidID(id) || v < 1 {
		return project.ErrInvalid
	}
	return s.Repo.Remove(ctx, id, v)
}
