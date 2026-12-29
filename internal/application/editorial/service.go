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

// A queued post can outlive its original grant. Recheck the stored CMS,
// schedule and active editor before producing a publishing payload.
func (s Service) CheckHandoff(ctx context.Context, article articles.Article) error {
	if s.Rules == nil {
		if s.EnforceEditor {
			return ErrEditorDenied
		}
		return nil
	}
	return s.check(s.Rules(ctx), article, true, s.Now().UTC())
}

func (s Service) check(rules plans.Rules, a articles.Article, handoff bool, now time.Time) error {
	if s.EnforceEditor {
		format := "articles"
		if a.Kind == "book" {
			format = "books"
		}
		if !rules.Enabled(format) {
			return ErrEditorDenied
		}
	}
	if handoff && s.Rules != nil {
		due, _ := time.Parse(time.RFC3339, a.ScheduledAt)
		if !rules.Allow(a.CMS, false, due.After(now)) {
			return ErrQueueDenied
		}
	}
	return nil
}

// Resolve plan access before opening the transaction. A workspace may use
// the same single database connection to resolve its current entitlement.
func (s Service) Update(ctx context.Context, id, action string, next articles.Article, d articles.Decision) (articles.Article, error) {
	admit := action == "submit" || action == "approve"
	handoff := admit || action == "confirm"
	var rules plans.Rules
	if (handoff || s.EnforceEditor && action == "save") && s.Rules != nil {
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
		if handoff || action == "save" {
			if err := s.check(rules, next, handoff, now); err != nil {
				return err
			}
		}
		if admit && s.Rules != nil {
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
