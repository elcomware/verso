// Package ports defines the contracts between Verso use cases and their adapters.
package ports

import (
	"context"

	"github.com/elcomware/verso/internal/domain/project"
)

// Projects is the project lifecycle available to inbound adapters.
type Projects interface {
	List(context.Context) ([]project.Summary, error)
	Load(context.Context, string) (project.Project, error)
	Save(context.Context, project.Project) (project.Summary, error)
	Delete(context.Context, string, int64) error
}

// ProjectStore atomically replaces the expected revision or returns project.ErrConflict.
type ProjectStore interface {
	All(context.Context) ([]project.Summary, error)
	Get(context.Context, string) (project.Project, error)
	Put(context.Context, project.Project, int64) error
	Remove(context.Context, string, int64) error
}
