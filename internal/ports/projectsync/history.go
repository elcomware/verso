package projectsync

import (
	"context"
	"time"

	"github.com/elcomware/verso/internal/domain/project"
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

// Brancher can preserve a separate local copy of a conflicting draft.
type Brancher interface {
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
