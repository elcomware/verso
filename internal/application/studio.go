// Package application owns both ports. Adapters implement these contracts.
package application

import (
	"context"
	"github.com/elcomware/social-studio/internal/project"
	"time"
)

type Projects interface {
	List(context.Context) ([]project.Summary, error)
	Load(context.Context, string) (project.Project, error)
	Save(context.Context, project.Project) (project.Summary, error)
	Delete(context.Context, string, int64) error
}

// Store atomically replaces the expected revision or returns ErrConflict.
type Store interface {
	All(context.Context) ([]project.Summary, error)
	Get(context.Context, string) (project.Project, error)
	Put(context.Context, project.Project, int64) error
	Remove(context.Context, string, int64) error
}
type Studio struct {
	Repo Store
	Now  func() time.Time
}

func (s Studio) List(ctx context.Context) ([]project.Summary, error) { return s.Repo.All(ctx) }
func (s Studio) Load(ctx context.Context, id string) (project.Project, error) {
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
func (s Studio) Save(ctx context.Context, p project.Project) (project.Summary, error) {
	if err := p.Validate(); err != nil {
		return project.Summary{}, err
	}
	expected := p.Revision
	p.Revision++
	p.Updated = s.Now().UTC()
	if err := s.Repo.Put(ctx, p, expected); err != nil {
		return project.Summary{}, err
	}
	return project.Summary{ID: p.ID, Name: p.Name, Revision: p.Revision, Updated: p.Updated}, nil
}
func (s Studio) Delete(ctx context.Context, id string, v int64) error {
	if !project.ValidID(id) || v < 1 {
		return project.ErrInvalid
	}
	return s.Repo.Remove(ctx, id, v)
}
