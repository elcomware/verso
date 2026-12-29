package projectsync

import (
	"context"
	"errors"
)

var (
	ErrNotFound     = errors.New("hosted project or revision not found")
	ErrChanged      = errors.New("hosted project revision changed")
	ErrProjectLimit = errors.New("hosted project limit reached")
	ErrInvalidPiece = errors.New("invalid source piece")
)

// ProjectWrite carries both identities. The store must recheck membership
// and compare revisions in the same transaction that records authorship.
type ProjectWrite struct {
	Workspace, Author, ID string
	Expected              int64
	Capacity              int
	Document              []byte // nil creates a deletion marker
}

type HostedProjects interface {
	Index(ctx context.Context, workspace string) ([]Revision, error)
	// A zero revision reads the current document. A positive value requires
	// the current revision to match before comparing the page count.
	Current(ctx context.Context, workspace, id string, revision int64) ([]byte, error)
	Commit(context.Context, ProjectWrite) error
}

type HostedHistory interface {
	Versions(ctx context.Context, workspace, id, fallbackAuthor string) ([]Version, error)
	Version(ctx context.Context, workspace, id string, revision int64) ([]byte, error)
}

type HostedSources interface {
	// A nil piece reads data or metadata. A write must validate the current
	// revision and apply its quota and deduplication checks atomically.
	Source(ctx context.Context, workspace, id, slot string, part int, revision int64, piece *Piece) (Piece, error)
}
