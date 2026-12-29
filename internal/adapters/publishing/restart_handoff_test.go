package publishing

import (
	"errors"
	"path/filepath"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

// EW-071. One slide is still in staging when the worker stops. Reopening
// SQLite must preserve its original expiry and the decision made on recovery.
func TestInstagramPartialRestartCleanup(t *testing.T) {
	for _, outcome := range []string{"timeout", "cancel", "reconcile"} {
		t.Run(outcome, func(t *testing.T) {
			ctx := t.Context()
			p, e := instagramFixture(t)
			_, _, observation := instagramRun(t)
			path := filepath.Join(t.TempDir(), "staging.sqlite")
			q := openInstagramQueue(t, path, p.Workspace)
			reopen := func() {
				t.Helper()
				if err := q.db.Close(); err != nil {
					t.Fatal(err)
				}
				q = openInstagramQueue(t, path, p.Workspace)
			}
			e = scheduleInstagram(t, q, p, e)
			start := p.ScheduledAt.Add(-2 * instagramWindow)
			if err := q.tick(ctx, p.ID, start, e, instagramObservation{}); err != nil {
				t.Fatal(err)
			}
			partial := instagramObservation{Children: []string{"FINISHED", "IN_PROGRESS"}}
			if err := q.tick(ctx, p.ID, start.Add(time.Minute), e, partial); err != nil {
				t.Fatal(err)
			}
			reopen()
			checkInstagram(t, q, p.ID, instagramChildren, 1, 0, "")
			phase, attempts, receipt := core.Held, 0, ""
			switch outcome {
			case "timeout":
				expiry := start.Add(instagramWindow)
				if _, err := q.staged(ctx, p.ID, 1, expiry.Add(-time.Millisecond), e); err != nil {
					t.Fatal(err)
				}
				if _, err := q.staged(ctx, p.ID, 1, expiry, e); !errors.Is(err, core.ErrAccess) {
					t.Fatal("restart extended temporary read access", err)
				}
				if err := q.tick(ctx, p.ID, expiry, e, partial); !errors.Is(err, core.ErrTime) {
					t.Fatal("incomplete slide at deadline", err)
				}
			case "cancel":
				phase = core.Cancelled
				if err := q.cancel(ctx, p.ID); err != nil {
					t.Fatal(err)
				}
			case "reconcile":
				for _, n := range []int{2, 3} {
					if err := q.tick(ctx, p.ID, start.Add(time.Duration(n)*time.Minute), e, observation); err != nil {
						t.Fatal(err)
					}
				}
				reopen()
				checkInstagram(t, q, p.ID, instagramReady, 0, 0, "")
				onlyID := instagramObservation{PostID: observation.PostID}
				if err := q.tick(ctx, p.ID, p.ScheduledAt, e, onlyID); !errors.Is(err, core.ErrPending) {
					t.Fatal("submission without independent lookup", err)
				}
				reopen()
				revoked := e
				revoked.Grant.Approved = false
				if err := q.review(ctx, p.ID, p.ScheduledAt, revoked, observation); !errors.Is(err, core.ErrGrant) {
					t.Fatal("review ignored revoked grant", err)
				}
				reopen()
				checkInstagram(t, q, p.ID, core.Unknown, 0, 1, "")
				if err := q.review(ctx, p.ID, p.ScheduledAt.Add(time.Minute), e, observation); err != nil {
					t.Fatal(err)
				}
				phase, attempts, receipt = instagramVerified, 1, observation.PostID
			}
			reopen()
			after := p.ScheduledAt.Add(2 * time.Minute)
			if ids, err := q.due(ctx, after); err != nil || len(ids) != 0 {
				t.Fatal("terminal trial became runnable", ids, err)
			}
			if err := q.tick(ctx, p.ID, after, e, observation); !errors.Is(err, core.ErrConflict) {
				t.Fatal("replayed a terminal trial", err)
			}
			checkInstagram(t, q, p.ID, phase, 0, attempts, receipt)
		})
	}
}

// EW-075. All configured destinations use inert publishers. A new grant
// arriving after a restart must never upgrade an existing manual reminder.
func TestUnapprovedDestinationsStayManualAcrossRestart(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2030, 1, 5, 13, 0, 0, 0, time.UTC)
	due := now.Add(time.Hour)
	path := filepath.Join(t.TempDir(), "queue.sqlite")
	db := database(t, path)
	q := core.Queue{
		Store: publishingdb.New(db), Now: func() time.Time { return now },
		Providers: map[string]core.Publisher{},
		Grants: func(channel, account string) core.Grant {
			g := fixtureGrant(channel, account)
			g.Approved = false
			return g
		},
	}
	accounts := map[string]string{
		"mastodon": "@studio@host.test", "bluesky": "@studio.test",
		"linkedin": "urn:li:organization:42", "facebook": "Page 420",
		"instagram": "@studio", "tiktok": "@studio", "youtube": "@studio",
		"pinterest": "@studio", "x": "@studio", "threads": "@studio", "whatsapp": "@studio",
	}
	for channel, account := range accounts {
		q.Providers[channel] = &fake{account: account}
	}
	channels := q.Channels()
	if len(channels) != len(accounts) {
		t.Fatalf("expected a manual case per destination, got %d for %d accounts", len(accounts), len(channels))
	}
	img := photo(t, "jpeg")
	for _, ch := range channels {
		if ch.Connected || len(ch.Accounts) != 0 || ch.Account != "" || accounts[ch.ID] == "" {
			t.Fatal("unexpected automatic route or missing manual fixture", ch)
		}
		s := core.Snapshot{
			ID: ch.ID, Channel: ch.ID, Project: "Atelier", ScheduledAt: due, TimeZone: "Africa/Lome",
			Image: img, Caption: "Lomé · " + ch.ID, Alt: "Affiche", Auto: true, Account: accounts[ch.ID],
		}
		if _, err := q.Schedule(ctx, s); !errors.Is(err, core.ErrGrant) {
			t.Fatalf("%s: expected refusal without approval, got %v", ch.ID, err)
		}
		s.Auto = false
		row, err := q.Schedule(ctx, s)
		if err != nil || row.Auto || row.Account != "" || row.Status != core.Queued {
			t.Fatal(ch.ID, "manual schedule", row, err)
		}
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	q.Store = publishingdb.New(database(t, path))
	q.Grants = fixtureGrant
	now = due
	for _, ch := range q.Channels() {
		// The four optional adapters now have synthetic approvals. The other
		// seven must remain unavailable even with a configured publisher.
		want := ch.ID == "mastodon" || ch.ID == "bluesky" || ch.ID == "linkedin" || ch.ID == "facebook"
		if ch.Connected != want {
			t.Fatalf("%s: connected=%t, want %t after restoring fixture grants", ch.ID, ch.Connected, want)
		}
	}
	if err := q.Store.Advance(ctx, now); err != nil {
		t.Fatal(err)
	}
	for channel := range accounts {
		if err := q.Dispatch(ctx, channel); err != nil {
			t.Fatal(channel, err)
		}
		d := delivery(t, q, channel)
		media, err := q.Store.Media(ctx, channel)
		if err != nil || media != img || d.Channel != channel || d.Caption != "Lomé · "+channel || d.Alt != "Affiche" ||
			d.Status != core.Manual || d.Account != "" || d.Auto || !d.ScheduledAt.Equal(due) || d.Receipt != "" ||
			d.VerifiedAt != nil || d.ConfirmedAt != nil || q.Providers[channel].(*fake).sends.Load() != 0 {
			t.Fatal(channel, "manual handoff changed on restart", d, err)
		}
	}
}
