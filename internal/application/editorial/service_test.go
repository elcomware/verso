package editorial_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/application/editorial"
	"github.com/elcomware/verso/internal/domain/articles"
	"github.com/elcomware/verso/internal/domain/plans"
	port "github.com/elcomware/verso/internal/ports/editorial"
)

// Only writes are valid in these tests. A read outside the transaction
// would hit the nil Store and fail the test.
type store struct {
	port.Store
	tx          transaction
	writing     bool
	commitError error
}

func (s *store) Write(_ context.Context, fn func(port.Transaction) error) error {
	s.writing = true
	defer func() { s.writing = false }()
	pending := s.tx
	if err := fn(&pending); err != nil {
		return err
	}
	if s.commitError != nil {
		return s.commitError
	}
	s.tx = pending
	return nil
}

type transaction struct {
	current articles.Article
	pending int
}

func (t *transaction) Load(_ context.Context, id string) (articles.Article, error) {
	if id != t.current.ID {
		return articles.Article{}, port.ErrMissing
	}
	return t.current, nil
}
func (t *transaction) CountOtherQueued(context.Context, string) (int, error) { return t.pending, nil }
func (t *transaction) Save(_ context.Context, a articles.Article, _ time.Time) error {
	t.current = a
	return nil
}

func TestEditorialAdmissionAndAtomicRevision(t *testing.T) {
	now := time.Date(2030, 7, 10, 14, 0, 0, 0, time.UTC)
	s := &store{}
	grants := plans.Rules{"network.manual": 1, "publish.manual": 1, "publish.schedule": 1, "queue": 1, "books": 1}
	editor := editorial.Service{Store: s, Now: func() time.Time { return now }, EnforceEditor: true,
		Rules: func(context.Context) plans.Rules {
			if s.writing {
				t.Fatal("policy lookup would contend with the write transaction")
			}
			return grants
		}}
	draft := articles.Article{
		Summary: articles.Summary{ID: "story", Title: "La rentrée", CMS: "manual", Site: "https://press.example.org", Zone: "Africa/Lome", ScheduledAt: "2030-07-10T16:00:00+01:00"},
		Blocks:  []articles.Block{{ID: "intro", Kind: "paragraph", Text: "Bonjour."}},
	}
	act := func(action string, rev int64) error {
		_, err := editor.Update(t.Context(), "story", action, draft, articles.Decision{Revision: rev})
		return err
	}
	if err := act("save", 0); err != editorial.ErrEditorDenied || s.tx.current.Revision != 0 {
		t.Fatalf("denied editor: %v", err)
	}
	grants["articles"] = 1
	if err := act("save", 0); err != nil {
		t.Fatal(err)
	}
	s.tx.pending = 1
	if err := act("submit", 1); err != editorial.ErrQueueDenied || s.tx.current.Revision != 1 {
		t.Fatalf("full queue: %v", err)
	}
	s.tx.pending = 0
	s.commitError = errors.New("interrupted commit")
	if err := act("submit", 1); err != s.commitError || s.tx.current.Status != "draft" {
		t.Fatalf("failed commit: %v", err)
	}
	s.commitError = nil
	if err := act("submit", 1); err != nil || s.tx.current.Revision != 2 {
		t.Fatalf("retry: %v", err)
	}
	if err := act("submit", 1); err != articles.ErrConflict {
		t.Fatalf("stale revision: %v", err)
	}
}
