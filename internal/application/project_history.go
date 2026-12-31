package application

import (
	"context"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

// Access to the live document is necessary even when requesting an old revision.
// Restores use Save with the current head revision, never an unconditional write.
func (s ProjectService) history(ctx context.Context, id string) (projectsync.History, error) {
	if _, err := s.Load(ctx, id); err != nil {
		return nil, err
	}
	store, ok := s.Repo.(projectsync.History)
	if !ok {
		return nil, project.ErrMissing
	}
	return store, nil
}

func (s ProjectService) Versions(ctx context.Context, id string) ([]projectsync.Version, error) {
	h, err := s.history(ctx, id)
	if err != nil {
		return nil, err
	}
	return h.Versions(ctx, id)
}

func (s ProjectService) Version(ctx context.Context, id string, n int64) (project.Project, error) {
	h, err := s.history(ctx, id)
	if err != nil {
		return project.Project{}, err
	}
	p, err := h.Version(ctx, id, n)
	if err != nil {
		return project.Project{}, err
	}
	if p.PrivateOwner() && !s.Owner {
		return project.Project{}, projectsync.ErrAccess
	}
	if p.ID != id || p.Revision != n || p.Validate() != nil {
		return project.Project{}, project.ErrInvalid
	}
	return p, nil
}
