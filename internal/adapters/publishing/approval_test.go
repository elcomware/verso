package publishing

import (
	"database/sql"
	"errors"
	"path/filepath"
	"strings"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

func reviewFixture(t *testing.T, automatic bool) (core.Queue, *sql.DB, core.Snapshot, *fake) {
	t.Helper()
	db := database(t, filepath.Join(t.TempDir(), "private.db"))
	_, err := db.Exec(`CREATE TABLE projects(id TEXT PRIMARY KEY,name TEXT,revision INTEGER,document BLOB);
 INSERT INTO projects VALUES ('source','Workshop',7,'{"pages":[{"id":"poster"}]}');
 INSERT INTO projects VALUES ('other','Workshop',7,'{"pages":[{"id":"poster"}]}');`)
	if err != nil {
		t.Fatal(err)
	}
	s := publishingdb.New(db)
	if err = s.Migrate(); err != nil {
		t.Fatal(err)
	}
	provider := &fake{account: "studio"}
	q := core.Queue{Store: s, Grants: fixtureGrant, Now: func() time.Time { return time.Date(2030, 1, 5, 12, 0, 0, 0, time.UTC) }, Providers: map[string]core.Publisher{"mastodon": provider}}
	j := core.Snapshot{ID: "job", Project: "Workshop", Channel: "mastodon", Account: "studio", Auto: automatic, Caption: "Welcome", Alt: "Invitation", Image: photo(t, "png"), Review: &core.ApprovalSource{ProjectID: "source", Revision: 7, PageID: "poster", Audience: "public"}}
	return q, db, j, provider
}
func reviewedItem(t *testing.T, q core.Queue, status string) core.Delivery {
	t.Helper()
	rows, err := q.Store.List(t.Context())
	if err != nil || len(rows) != 1 || rows[0].Status != status || rows[0].Approval == nil {
		t.Fatalf("expected %s, got %+v, %v", status, rows, err)
	}
	return rows[0]
}
func TestApprovalRequiresExactSavedOutput(t *testing.T) {
	q, db, j, p := reviewFixture(t, true)
	ctx := t.Context()
	for _, bad := range []core.ApprovalSource{
		{ProjectID: "source", PageID: "poster", Revision: 6, Audience: "public"},
		{ProjectID: "source", PageID: "wrong", Revision: 7, Audience: "public"},
		{ProjectID: "source", PageID: "poster", Revision: 7, Audience: "limited"},
	} {
		wrong := j
		wrong.Review = &bad
		if _, err := q.Schedule(ctx, wrong); !errors.Is(err, core.ErrApproval) {
			t.Fatalf("accepted invalid source: %v", err)
		}
	}
	if _, err := q.Schedule(ctx, j); err != nil {
		t.Fatal(err)
	}
	a := reviewedItem(t, q, core.Awaiting).Approval
	if a.Output != "image/png" || a.Channel != j.Channel || a.Account != j.Account || a.Approver != "" || a.ApprovedAt != nil || a.Revision != 7 || len(a.Fingerprint) != 64 {
		t.Fatalf("unexpected review metadata: %+v", a)
	}
	if err := q.Dispatch(ctx, j.Channel); err != nil || p.sends.Load() != 0 {
		t.Fatal("sent before approval", err)
	}
	if err := q.Store.Advance(ctx, q.Now()); err != nil {
		t.Fatal(err)
	}
	if _, err := q.Approve(ctx, j.ID, a.Fingerprint, "Lou", false); !errors.Is(err, core.ErrApproval) {
		t.Fatal("unchecked review", err)
	}
	if _, err := q.Approve(ctx, j.ID, a.Fingerprint, "  ", true); !errors.Is(err, core.ErrApproval) {
		t.Fatal("missing name", err)
	}
	if _, err := q.Approve(ctx, j.ID, strings.Repeat("a", 64), "Lou", true); !errors.Is(err, core.ErrConflict) {
		t.Fatal("wrong output", err)
	}
	if _, err := q.Approve(ctx, j.ID, a.Fingerprint, "Lou", true); err != nil {
		t.Fatal(err)
	}
	if _, err := q.Approve(ctx, j.ID, a.Fingerprint, "Ama", true); !errors.Is(err, core.ErrConflict) {
		t.Fatal("decision replaced", err)
	}
	if err := publishingdb.New(db).Migrate(); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec("UPDATE projects SET revision=8 WHERE id='other'"); err != nil {
		t.Fatal(err)
	}
	if a := reviewedItem(t, q, core.Queued).Approval; a.Approver != "Lou" || a.ApprovedAt == nil || !a.ApprovedAt.Equal(q.Now()) {
		t.Fatalf("lost approver %+v", a)
	}
	if err := q.Dispatch(ctx, j.Channel); err != nil || p.sends.Load() != 1 {
		t.Fatal("approved dispatch failed", err)
	}
	if _, err := db.Exec("DELETE FROM projects"); err != nil {
		t.Fatal(err)
	}
	if x := reviewedItem(t, q, core.Published); x.Approval.InvalidatedAt != nil || x.Receipt != "abc" {
		t.Fatal("completed receipt changed")
	}
}
func TestApprovalInvalidatesAndHoldsBeforeDispatch(t *testing.T) {
	for label, mutation := range map[string]string{
		"revision":    "UPDATE projects SET revision=8 WHERE id='source'",
		"art":         "UPDATE projects SET document='{}' WHERE id='source'",
		"removed":     "DELETE FROM projects WHERE id='source'",
		"caption":     "UPDATE deliveries SET caption='changed'",
		"alt":         "UPDATE deliveries SET alt='changed'",
		"image":       "UPDATE deliveries SET image='changed'",
		"audience":    "UPDATE deliveries SET audience='limited'",
		"account":     "UPDATE deliveries SET account='new'",
		"identity":    "UPDATE deliveries SET subject='new'",
		"destination": "UPDATE deliveries SET channel='linkedin'",
		"schedule":    "UPDATE deliveries SET scheduled=scheduled+1",
	} {
		t.Run(label, func(t *testing.T) {
			ctx := t.Context()
			q, db, j, p := reviewFixture(t, true)
			if _, err := q.Schedule(ctx, j); err != nil {
				t.Fatal(err)
			}
			proof := reviewedItem(t, q, core.Awaiting).Approval.Fingerprint
			if _, err := q.Approve(ctx, j.ID, proof, "Ama", true); err != nil {
				t.Fatal(err)
			}
			if _, err := db.Exec(mutation); err != nil {
				t.Fatal(err)
			}
			if err := q.Store.Advance(ctx, q.Now()); err != nil {
				t.Fatal(err)
			}
			if err := q.Dispatch(ctx, j.Channel); err != nil || p.sends.Load() != 0 {
				t.Fatal("stale output dispatched", err)
			}
			held := reviewedItem(t, q, core.Held).Approval
			if held.InvalidatedAt == nil || held.Approver != "Ama" || held.Channel != j.Channel || held.Fingerprint != proof {
				t.Fatalf("invalid audit: %+v", held)
			}
			if _, err := q.Store.ForReplacement(ctx, j.ID); !errors.Is(err, core.ErrConflict) {
				t.Fatal("stale revision rescheduled")
			}
			if _, err := q.Approve(ctx, j.ID, proof, "Ama", true); !errors.Is(err, core.ErrConflict) {
				t.Fatal("stale approval replayed")
			}
		})
	}
}
func TestApprovalManualWithdrawal(t *testing.T) {
	ctx := t.Context()
	q, _, j, _ := reviewFixture(t, false)
	j.Review.Audience = "limited"
	if _, err := q.Schedule(ctx, j); err != nil {
		t.Fatal(err)
	}
	proof := reviewedItem(t, q, core.Awaiting).Approval.Fingerprint
	if _, err := q.Approve(ctx, j.ID, proof, "Lou", true); err != nil {
		t.Fatal(err)
	}
	if n, err := q.Store.Due(ctx); err != nil || n != 1 {
		t.Fatal("manual delivery missing", n, err)
	}
	if _, err := q.Withdraw(ctx, j.ID, proof); err != nil {
		t.Fatal(err)
	}
	if n, err := q.Store.Due(ctx); err != nil || n != 0 {
		t.Fatal("held item remains due", n, err)
	}
	if err := q.Store.ConfirmManual(ctx, j.ID, q.Now(), ""); !errors.Is(err, core.ErrConflict) {
		t.Fatal("confirmed a held job")
	}
	if _, err := q.Store.Media(ctx, j.ID); err == nil {
		t.Fatal("downloaded a held item")
	}
	if err := q.Store.Cancel(ctx, j.ID); err != nil {
		t.Fatal(err)
	}
	reviewedItem(t, q, core.Cancelled)
}

func TestApprovalStaleReviewCannotReleaseAfterSave(t *testing.T) {
	q, db, j, _ := reviewFixture(t, false)
	ctx := t.Context()
	if _, err := q.Schedule(ctx, j); err != nil {
		t.Fatal(err)
	}
	proof := reviewedItem(t, q, core.Awaiting).Approval.Fingerprint
	if _, err := db.Exec("UPDATE projects SET revision=8 WHERE id='source'"); err != nil {
		t.Fatal(err)
	}
	if _, err := q.Approve(ctx, j.ID, proof, "Kofi", true); !errors.Is(err, core.ErrConflict) {
		t.Fatal("released stale review", err)
	}
	held := reviewedItem(t, q, core.Held).Approval
	if held.Approver != "" || held.InvalidatedAt == nil || held.ApprovedAt != nil {
		t.Fatal("stale tab recorded approval")
	}
}

func TestApprovalChangeAtProviderAttemptBoundary(t *testing.T) {
	for _, attempted := range []bool{false, true} {
		ctx := t.Context()
		q, db, j, _ := reviewFixture(t, true)
		if _, err := q.Schedule(ctx, j); err != nil {
			t.Fatal(err)
		}
		proof := reviewedItem(t, q, core.Awaiting).Approval.Fingerprint
		if _, err := q.Approve(ctx, j.ID, proof, "Ama", true); err != nil {
			t.Fatal(err)
		}
		if _, err := q.Store.Claim(ctx, j.Channel, q.Now()); err != nil {
			t.Fatal(err)
		}
		attempt := core.Attempt{Author: "fixture", Media: "fixture", At: q.Now()}
		if attempted {
			if err := q.Store.RecordAttempt(ctx, j.ID, attempt); err != nil {
				t.Fatal(err)
			}
		}
		if _, err := db.Exec("UPDATE projects SET revision=8 WHERE id='source'"); err != nil {
			t.Fatal(err)
		}
		if attempted {
			if err := q.Store.Finish(ctx, j.ID, core.Outcome{Status: core.Unknown}, q.Now()); err != nil {
				t.Fatal(err)
			}
			reviewedItem(t, q, core.Unknown)
		} else {
			if err := q.Store.RecordAttempt(ctx, j.ID, attempt); !errors.Is(err, core.ErrConflict) {
				t.Fatal("write started after project changed", err)
			}
			reviewedItem(t, q, core.Held)
		}
	}
}
