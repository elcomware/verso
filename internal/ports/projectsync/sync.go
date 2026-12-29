// Package projectsync defines the project sync contracts and transfer records.
package projectsync

import (
	"context"

	"github.com/elcomware/verso/internal/domain/project"
)

// Synchronizer is the application entry point for a signed-in workspace.
type Synchronizer interface {
	Info(context.Context, string) (Info, error)
	Set(context.Context, string, int64, bool) (Info, error)
	Sync(context.Context, string, bool) Status
	Review(context.Context, string) (Review, error)
	Preview(context.Context, string, int64) (project.Project, error)
	Resolve(context.Context, string, Decision) (project.Project, error)
	Source(context.Context, string, string, int, *Piece) (Piece, error)
}

// Capability lets a remote report a disabled pilot or a revoked grant.
type Capability interface {
	ProjectSyncEnabled() bool
}

type Revision struct {
	ID       string `json:"id"`
	Revision int64  `json:"revision"`
	Deleted  bool   `json:"deleted,omitempty"`
}
type Remote interface {
	Index(context.Context) ([]Revision, error)
	Load(context.Context, string) (project.Project, error)
	// Commit uses the expected cloud revision. A nil document marks a deletion.
	Commit(context.Context, string, int64, *project.Project) (Revision, error)
}
type State struct {
	Current, Local, Cloud, Bytes int64
	Enabled                      bool
}
type Local interface {
	Changes(context.Context, string) (map[string]State, error)
	Consent(context.Context, string, int64, bool) error
	Get(context.Context, string) (project.Project, error)
	Apply(context.Context, Revision, State, *project.Project, bool) (string, error)
	Acknowledge(context.Context, string, State, int64) error
}
type Status string

const (
	LocalOnly Status = "local"
	Pending   Status = "pending"
	Synced    Status = "synced"
	Conflict  Status = "conflict"
)

type Info struct {
	Enabled  bool   `json:"enabled"`
	Bytes    int64  `json:"bytes"`
	State    Status `json:"state"`
	Revision int64  `json:"revision"`
}
