package publishing

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

func TestRenewalNeedsFreshApproval(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 26, 8, 0, 0, 0, time.UTC)
	provider := &fake{account: "@fixture"}
	active := true
	queue := core.Queue{Grants: fixtureGrant, Store: publishingdb.New(database(t, ":memory:")), Providers: map[string]core.Publisher{"mastodon": provider}, Now: func() time.Time { return now }, CanAutomate: func(context.Context) bool { return active }}
	approved := core.Snapshot{ID: "scheduled", Project: "Story", Image: photo(t, "jpeg"), Auto: true, Account: provider.Account(), Channel: "mastodon", ScheduledAt: now.Add(time.Minute)}
	if _, err := queue.Schedule(ctx, approved); err != nil {
		t.Fatal(err)
	}
	active = false
	now = approved.ScheduledAt
	dispatch := func(want int32) {
		t.Helper()
		if err := queue.Dispatch(ctx, approved.Channel); err != nil || provider.sends.Load() != want {
			t.Fatalf("dispatch %v, sent %d", err, provider.sends.Load())
		}
	}
	dispatch(0)
	next := core.Snapshot{ID: "retry", Auto: true, Account: provider.Account(), ScheduledAt: now.Add(time.Minute)}
	if _, err := queue.Replace(ctx, approved.ID, next); !errors.Is(err, core.ErrAccess) {
		t.Fatalf("expired plan allowed replacement: %v", err)
	}
	active = true
	dispatch(0)
	if _, err := queue.Replace(ctx, approved.ID, core.Snapshot{ID: "no-consent", ScheduledAt: next.ScheduledAt}); !errors.Is(err, core.ErrConsent) {
		t.Fatalf("missing consent: %v", err)
	}
	if _, err := queue.Replace(ctx, approved.ID, next); err != nil {
		t.Fatal(err)
	}
	dispatch(0)
	now = next.ScheduledAt
	dispatch(1)
	dispatch(1)
}

func TestPolicyRecheckedAtDispatch(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	provider := &fake{account: "@fixture"}
	rules := plans.Default().Matrix[plans.Ultimate]
	q := core.Queue{Grants: fixtureGrant, Store: publishingdb.New(database(t, ":memory:")), Now: func() time.Time { return now }, Providers: map[string]core.Publisher{"mastodon": provider},
		Allowance: func(ctx context.Context, ch string, auto, later bool) int {
			if rules.Allow(ch, auto, later) {
				return 1
			}
			return 0
		}}
	v := core.Snapshot{ID: "one", Project: "Test", Channel: "mastodon", Auto: true, Account: provider.Account(), Image: photo(t, "jpeg")}
	ctx := t.Context()
	rules["publish.now"] = 0
	if _, err := q.Schedule(ctx, v); err != core.ErrAccess {
		t.Fatal("posted now")
	}
	v.ScheduledAt = now.Add(time.Minute)
	if _, err := q.Schedule(ctx, v); err != nil {
		t.Fatal(err)
	}
	v.ID = "two"
	v.Caption = "other"
	if _, err := q.Schedule(ctx, v); err != core.ErrAccess {
		t.Fatal("queue limit")
	}
	rules["publish.now"] = 1
	rules["publish.schedule"] = 0
	now = v.ScheduledAt
	if err := q.Dispatch(ctx, v.Channel); err != nil || provider.sends.Load() != 0 {
		t.Fatal("ignored scheduled revocation")
	}
	v.Auto = false
	rules["network.mastodon"] = 0
	if _, err := q.Schedule(ctx, v); err != core.ErrAccess {
		t.Fatal("network denied")
	}
}
