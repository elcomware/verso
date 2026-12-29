package publishing

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"path/filepath"
	"strings"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

func TestScopedSocialDirectoryAndSeries(t *testing.T) {
	q, db, j, _ := reviewFixture(t, false)
	mux := http.NewServeMux()
	register(mux, q)
	ctx := t.Context()
	const path = "/api/channels/profiles"
	add := func(handle string) core.Target {
		var v core.Target
		out := api(t, mux, "POST", path, map[string]string{"name": "Agency", "channel": "instagram", "kind": "profile", "handle": handle}, 200)
		if json.Unmarshal([]byte(out), &v) != nil || v.ID == "" || v.Handle != handle {
			t.Fatal(out)
		}
		return v
	}
	a, b := add("@studioA"), add("@studioB")
	api(t, mux, "POST", path, map[string]string{"name": "Agency", "channel": "instagram", "kind": "profile", "handle": "StudioA"}, 409)
	for _, input := range []map[string]string{
		{"name": "Agency", "channel": "facebook", "kind": "profile", "handle": "@page"},
		{"name": "Agency", "channel": "instagram", "kind": "profile", "handle": "@test", "token": "fake"},
		{"name": "Agency", "channel": "instagram", "kind": "profile", "handle": "https://example.test"},
	} {
		api(t, mux, "POST", path, input, 400)
	}
	other := publishingdb.New(database(t, filepath.Join(t.TempDir(), "other.db")))
	if _, err := other.Profile(ctx, a.ID, "instagram"); !errors.Is(err, core.ErrTarget) {
		t.Fatal(err)
	}
	j.ProfileID = a.ID
	if _, err := q.Schedule(ctx, j); !errors.Is(err, core.ErrTarget) {
		t.Fatal(err)
	}
	j.Channel = "instagram"
	j.Caption = "Hello"
	j.Styles = []core.CaptionRun{{Mark: "bold", Text: "different"}}
	if _, err := q.Schedule(ctx, j); !errors.Is(err, core.ErrInvalid) {
		t.Fatal(err)
	}
	j.Styles = []core.CaptionRun{{Mark: "bold", Text: "Hello"}}
	j.Account = ""
	j.ScheduledAt = q.Now().Add(time.Hour)
	next := func(id string, days int) core.Occurrence {
		at := j.ScheduledAt.AddDate(0, 0, days)
		return core.Occurrence{ID: id, ScheduledAt: at, LocalTime: at.Format("2006-01-02T15:04")}
	}
	j.Following = []core.Occurrence{next("second", 1), next("third", 2)}
	// No partial series survives a plan limit.
	q.Allowance = func(_ context.Context, _ string, _, _ bool) int { return 2 }
	if _, err := q.Schedule(ctx, j); !errors.Is(err, core.ErrAccess) {
		t.Fatal(err)
	}
	if rows, _ := q.Store.List(ctx); len(rows) != 0 {
		t.Fatal("partial series")
	}
	q.Allowance = nil
	receipt, err := q.Schedule(ctx, j)
	if err != nil || receipt.Target == nil || *receipt.Target != a || receipt.Account != "" || receipt.Status != "awaiting" || len(receipt.Following) != 2 {
		t.Fatal(receipt, err)
	}
	j.ID = "other"
	j.ProfileID = b.ID
	j.Following = []core.Occurrence{next("other-second", 1), next("other-third", 2)}
	if _, err := q.Schedule(ctx, j); err != nil {
		t.Fatal(err)
	}
	if err := publishingdb.New(db).Migrate(); err != nil {
		t.Fatal(err)
	}
	rows, err := q.Store.List(ctx)
	if err != nil || len(rows) != 6 {
		t.Fatal(rows, err)
	}
	var size int
	if err := db.QueryRow("SELECT sum(length(image)) FROM series_media").Scan(&size); err != nil || size != 2*len(j.Image) {
		t.Fatal(err, size)
	}
	for _, row := range rows {
		if len(row.Styles) != 1 || row.Styles[0] != j.Styles[0] || row.Target == nil || row.Approval == nil || row.Approval.Target == nil || *row.Approval.Target != *row.Target || row.Account != "" || row.Auto {
			t.Fatal(row)
		}
		if media, err := q.Store.Media(ctx, row.ID); err != nil || media != j.Image {
			t.Fatal("missing source", err)
		}
	}
	api(t, mux, "DELETE", path+"/"+a.ID, nil, 200)
	if got := api(t, mux, "GET", path, nil, 200); strings.Contains(got, "studioA") || !strings.Contains(got, "studioB") {
		t.Fatal(got)
	}
	api(t, mux, "POST", "/api/deliveries/other-second/cancel-series", map[string]string{"seriesID": "job"}, 409)
	api(t, mux, "POST", "/api/deliveries/other-second/cancel-series", map[string]string{"seriesID": "other"}, 200)
	rows, err = q.Store.List(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range rows {
		if r.Target.ID == a.ID {
			if r.Status != core.Held || r.Approval.InvalidatedAt == nil {
				t.Fatal(r)
			}
		} else if r.ID == "other" {
			if r.Status != core.Awaiting {
				t.Fatal(r)
			}
		} else if r.Status != core.Cancelled {
			t.Fatal(r)
		}
	}
	j.Following = nil
	j.ProfileID = a.ID
	j.ID = "new"
	if _, err := q.Schedule(ctx, j); !errors.Is(err, core.ErrTarget) {
		t.Fatal(err)
	}
}

func TestAutomaticSeriesSelectsOneExactAccount(t *testing.T) {
	q, _, j, p := reviewFixture(t, true)
	other := &fake{account: "second"}
	q.Additional = map[string][]core.Publisher{"mastodon": {other}}
	if c := q.Channels()[0]; len(c.Accounts) != 2 || !c.Connected || c.Account != "" {
		t.Fatal(c)
	}
	j.Account = other.Account()
	now := q.Now()
	q.Now = func() time.Time { return now }
	j.ScheduledAt = now.Add(time.Hour)
	next := j.ScheduledAt.Add(24 * time.Hour)
	j.Following = []core.Occurrence{{ID: "two", ScheduledAt: next, LocalTime: next.Format("2006-01-02T15:04")}}
	ctx := t.Context()
	wrong := j
	wrong.ProfileID = "forged"
	if _, err := q.Schedule(ctx, wrong); !errors.Is(err, core.ErrConsent) {
		t.Fatal(err)
	}
	wrong = j
	wrong.Review = nil
	if _, err := q.Schedule(ctx, wrong); !errors.Is(err, core.ErrSeries) {
		t.Fatal(err)
	}
	wrong = j
	wrong.Following = []core.Occurrence{{ID: "two", ScheduledAt: next, LocalTime: "2030-01-01T12:00"}}
	if _, err := q.Schedule(ctx, wrong); !errors.Is(err, core.ErrSeries) {
		t.Fatal(err)
	}
	if _, err := q.Schedule(ctx, j); err != nil {
		t.Fatal(err)
	}
	rows, err := q.Store.List(ctx)
	if err != nil || len(rows) != 2 {
		t.Fatal(rows, err)
	}
	if _, err := q.Approve(ctx, j.ID, rows[0].Approval.Fingerprint, "Manager", true); !errors.Is(err, core.ErrConflict) {
		t.Fatal(err)
	}
	if _, err := q.Approve(ctx, j.ID, rows[1].Approval.Fingerprint, "Manager", true); err != nil {
		t.Fatal(err)
	}
	now = j.ScheduledAt
	if err := q.Dispatch(ctx, j.Channel); err != nil {
		t.Fatal(err)
	}
	now = next
	if err := q.Dispatch(ctx, j.Channel); err != nil {
		t.Fatal(err)
	}
	if p.sends.Load() != 0 || other.sends.Load() != 1 {
		t.Fatal("sent to wrong account or without occurrence approval")
	}
	q.Additional["mastodon"] = append(q.Additional["mastodon"], other)
	if _, err := q.Schedule(ctx, j); !errors.Is(err, core.ErrConsent) {
		t.Fatal(err)
	}
}
