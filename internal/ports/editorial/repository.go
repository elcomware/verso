// Package editorial defines the workspace's article and book storage boundary.
package editorial

import (
	"context"
	"errors"
	"time"

	"github.com/elcomware/verso/internal/domain/articles"
)

var (
	ErrMissing = errors.New("article not found")
	ErrHeld    = errors.New("check the existing CMS scheduling attempt before proceeding")
)

type Reader interface {
	Load(context.Context, string) (articles.Article, error)
}

// A transaction cannot escape the Write callback. CountOtherQueued and Save
// see the same revision as Load, so approvals cannot skip the workspace cap.
type Transaction interface {
	Reader
	CountOtherQueued(context.Context, string) (int, error)
	Save(context.Context, articles.Article, time.Time) error
}

type Store interface {
	Reader
	List(context.Context) ([]articles.Summary, error)
	Due(context.Context, time.Time) (int, error)
	Write(context.Context, func(Transaction) error) error
}

type Attempt struct {
	Account, CMS, Site, Article string
	Revision                    int64
	Snapshot                    [32]byte
}

// Attempts keeps the durable hold separate from the manual publishing state.
type Attempts interface {
	Reader
	Reserve(context.Context, Attempt, string) error
	RecordReceipt(context.Context, Attempt, string) error
	Confirm(context.Context, Attempt, string) error
}
