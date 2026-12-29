package publishing

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/application/syncservice"
	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

func TestDisconnectIsScopedAndDurable(t *testing.T) {
	q, db, item, p := reviewFixture(t, true)
	ctx := t.Context()
	s := publishingdb.New(db)
	q.Grants = approvedByWorkspace(s, fixtureGrant)
	second := &fake{account: "other"}
	q.Additional = map[string][]core.Publisher{"mastodon": {second}}
	_, err := q.Schedule(ctx, item)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = q.Approve(ctx, item.ID, reviewedItem(t, q, core.Awaiting).Approval.Fingerprint, "Test", true); err != nil {
		t.Fatal(err)
	}
	future := item
	future.ID = "future"
	future.Caption = "A different caption"
	future.ScheduledAt = q.Now().Add(24 * time.Hour)
	if _, err = q.Schedule(ctx, future); err != nil {
		t.Fatal(err)
	}
	other := future
	other.ID = "other"
	other.Account = second.account
	if _, err = q.Schedule(ctx, other); err != nil {
		t.Fatal(err)
	}
	manual := future
	manual.Caption = "Separately approved manual text"
	manual.ID, manual.Account, manual.Auto = "manual", "", false
	if _, err = q.Schedule(ctx, manual); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	register(mux, q)
	const action = "channels/disconnect"
	if syncservice.ResourceAction("POST", action) != "channels.manage" {
		t.Fatal("missing channel permission")
	}
	for _, role := range []string{"reviewer", "brand-manager", "editor", "revoked"} {
		if syncservice.Membership("test", role, true).Allows("channels.manage") {
			t.Fatal("wrong manager", role)
		}
	}
	invoke := func(k core.ConnectionKey, want int) {
		t.Helper()
		raw, _ := json.Marshal(k)
		r := httptest.NewRequest("POST", "/api/"+action, bytes.NewReader(raw))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != want || (want == 200 && !bytes.Contains(w.Body.Bytes(), []byte(`"held":2`))) {
			t.Fatalf("got %d %s", w.Code, w.Body)
		}
	}
	g := fixtureGrant(item.Channel, item.Account)
	k := core.ConnectionKey{Channel: g.Channel, Account: g.Account, Subject: g.Subject, ExpiresAt: g.ExpiresAt}
	stale := k
	stale.ExpiresAt = stale.ExpiresAt.Add(time.Hour)
	invoke(stale, 409)
	stale = k
	stale.Subject = "another"
	invoke(stale, 409)
	invoke(k, 200)
	invoke(k, 409)
	for _, id := range []string{item.ID, future.ID} {
		row := delivery(t, q, id)
		if row.Status != core.Held || row.Approval.InvalidatedAt == nil {
			t.Fatalf("approval still active for %s", id)
		}
	}
	for _, id := range []string{manual.ID, other.ID} {
		if delivery(t, q, id).Status != core.Awaiting {
			t.Fatalf("unexpected hold %s", id)
		}
	}
	if err = s.Migrate(); err != nil {
		t.Fatal(err)
	}
	q.Grants = approvedByWorkspace(s, fixtureGrant)
	future.ID = "again"
	if _, err = q.Schedule(ctx, future); !errors.Is(err, core.ErrGrant) {
		t.Fatalf("reused grant %v", err)
	}
	// Race with admission. The disconnect committed between validation and storage.
	future.Subject = g.Subject
	future.GrantExpiry = g.ExpiresAt
	if err = s.Schedule(ctx, future, q.Now()); !errors.Is(err, core.ErrGrant) {
		t.Fatalf("late insert %v", err)
	}
	q.Grants = approvedByWorkspace(s, func(ch, account string) core.Grant {
		renewed := fixtureGrant(ch, account)
		renewed.ExpiresAt = renewed.ExpiresAt.Add(24 * time.Hour)
		return renewed
	})
	if _, err = q.Schedule(ctx, future); err != nil {
		t.Fatal(err)
	}
	if err = q.Dispatch(ctx, item.Channel); err != nil || p.sends.Load() != 0 || delivery(t, q, item.ID).Status != core.Held {
		t.Fatal("old item resumed", err)
	}
}

func TestHostRevocationBeforeDueAndAttemptBoundary(t *testing.T) {
	for _, mode := range []string{"lost-scope", "different-subject", "expired", "claimed", "attempted"} {
		t.Run(mode, func(t *testing.T) {
			q, db, item, p := reviewFixture(t, true)
			ctx := t.Context()
			s := publishingdb.New(db)
			if mode != "claimed" && mode != "attempted" {
				item.ScheduledAt = q.Now().Add(time.Hour)
			}
			_, err := q.Schedule(ctx, item)
			if err != nil {
				t.Fatal(err)
			}
			if _, err = q.Approve(ctx, item.ID, reviewedItem(t, q, core.Awaiting).Approval.Fingerprint, "Test", true); err != nil {
				t.Fatal(err)
			}
			if mode == "claimed" || mode == "attempted" {
				if _, err = s.Claim(ctx, item.Channel, q.Now()); err != nil {
					t.Fatal(err)
				}
			}
			if mode == "attempted" {
				if _, err = db.Exec("INSERT INTO delivery_attempts VALUES(?,?,?,?)", item.ID, q.Now().UnixMilli(), "author", "media"); err != nil {
					t.Fatal(err)
				}
			}
			q.Grants = func(channel, account string) core.Grant {
				g := fixtureGrant(channel, account)
				switch mode {
				case "lost-scope":
					g.Permissions = nil
				case "different-subject":
					g.Subject = "replacement"
				case "expired":
					g.ExpiresAt = q.Now()
				default:
					g.Approved = false
				}
				return g
			}
			if err = recheckIdentities(ctx, s, q); err != nil {
				t.Fatal(err)
			}
			expected := core.Held
			if mode == "attempted" {
				expected = core.Sending
			}
			if delivery(t, q, item.ID).Status != expected || p.sends.Load() != 0 {
				t.Fatalf("wanted %s", expected)
			}
		})
	}
}
