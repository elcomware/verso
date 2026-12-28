// Package editorial applies publication and format policy to document edits.
package editorial

import (
	"context"
	"errors"
	"time"

	"github.com/elcomware/verso/internal/domain/articles"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports/editorial"
)

type Service struct {
	Store         editorial.Store
	Now           func() time.Time
	Rules         plans.Source
	EnforceEditor bool
}

var (
	ErrEditorDenied = errors.New("editor not enabled")
	ErrQueueDenied  = errors.New("manual publication or queue limit")
)

// Resolve plan access before opening the transaction. A workspace may use
// the same single database connection to resolve its current entitlement.
func (s Service) Update(ctx context.Context, id, action string, next articles.Article, d articles.Decision) (articles.Article, error) {
	admit := action == "submit" || action == "approve"
	var rules plans.Rules
	if (admit || s.EnforceEditor && action == "save") && s.Rules != nil {
		rules = s.Rules(ctx)
	}
	err := s.Store.Write(ctx, func(tx editorial.Transaction) error {
		var err error
		now := s.Now().UTC()
		var current articles.Article
		if d.Revision > 0 {
			current, err = tx.Load(ctx, id)
			if err != nil {
				return err
			}
		}
		next, err = current.Revise(action, d, next, now)
		if err != nil {
			return err
		}
		if s.EnforceEditor && (admit || action == "save") {
			format := "articles"
			if next.Kind == "book" {
				format = "books"
			}
			if rules[format] != 1 {
				return ErrEditorDenied
			}
		}
		if admit && s.Rules != nil {
			due, _ := time.Parse(time.RFC3339, next.ScheduledAt)
			if rules["publish.manual"] != 1 || (due.After(now) && rules["publish.schedule"] != 1) {
				return ErrQueueDenied
			}
			count, err := tx.CountOtherQueued(ctx, id)
			if err != nil {
				return err
			}
			if count >= rules["queue"] {
				return ErrQueueDenied
			}
		}
		return tx.Save(ctx, next, now)
	})
	if err != nil {
		return articles.Article{}, err
	}
	return next, nil
}
