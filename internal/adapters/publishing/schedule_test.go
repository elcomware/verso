package publishing

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

func TestManualWallClockAndReplacement(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 26, 12, 0, 0, 0, time.UTC)
	q := core.Queue{Store: publishingdb.New(database(t, ":memory:")), Now: func() time.Time { return now }}
	mux := http.NewServeMux()
	register(mux, q)
	const path = "/api/deliveries"
	body := map[string]any{"id": "manual", "project": "Lomé", "caption": "Hello", "channel": "instagram", "timeZone": "Africa/Lome", "localTime": "2026-12-26T13:00", "scheduledAt": "2026-12-26T13:00:00Z", "image": photo(t, "jpeg")}
	api(t, mux, "POST", path, body, 200)
	confirm := map[string]bool{"posted": true}
	api(t, mux, "POST", path+"/manual/confirm", confirm, 409)
	change := map[string]any{"id": "later", "scheduledAt": "2026-12-26T14:00:00Z", "localTime": "2026-12-26T14:00", "timeZone": "Invalid/Zone"}
	api(t, mux, "POST", path+"/manual/replace", change, 400)
	change["timeZone"] = "Africa/Lome"
	api(t, mux, "POST", path+"/manual/replace", change, 200)
	api(t, mux, "POST", path+"/manual/replace", change, 409)
	now = now.Add(2 * time.Hour)
	if err := q.Store.Advance(ctx, now); err != nil {
		t.Fatal(err)
	}
	if got := api(t, mux, "GET", path+"/due", nil, 200); !strings.Contains(got, `"due":1`) {
		t.Fatal(got)
	}
	api(t, mux, "POST", path+"/later/confirm", map[string]bool{"posted": false}, 400)
	api(t, mux, "POST", path+"/later/confirm", confirm, 200)
	api(t, mux, "POST", path+"/later/confirm", confirm, 409)
	list, err := q.Store.List(ctx)
	if err != nil || len(list) != 2 || list[0].Status != core.Confirmed || list[0].TimeZone != "Africa/Lome" || list[0].ConfirmedAt == nil || list[0].Receipt != "" || list[0].VerifiedAt != nil || list[1].ReplacedBy != "later" {
		t.Fatal(list, err)
	}
	// Both occurrences of 01:30 on the fallback day are separate instants.
	body["timeZone"] = "America/New_York"
	body["localTime"] = "2027-11-07T01:30"
	body["id"] = "summer"
	body["scheduledAt"] = "2027-11-07T05:30:00Z"
	api(t, mux, "POST", path, body, 200)
	body["id"] = "winter"
	body["scheduledAt"] = "2027-11-07T06:30:00Z"
	api(t, mux, "POST", path, body, 200)
	body["id"] = "skipped"
	body["localTime"] = "2027-03-14T02:30"
	body["scheduledAt"] = "2027-03-14T07:30:00Z"
	api(t, mux, "POST", path, body, 400)
}

// All transports stay in process. An unexpected request fails the test.
// Exercise the actual four protocol adapters, poller and disk queue together.
func TestUnattendedPublishing(t *testing.T) {
	ctx := t.Context()
	var throttle atomic.Bool
	var sends atomic.Int32
	client := &http.Client{Transport: linkedInTransport(func(r *http.Request) (*http.Response, error) {
		if r.Body != nil {
			defer r.Body.Close()
		}
		res := &http.Response{StatusCode: 200, Header: make(http.Header)}
		var body string
		switch r.URL.Path {
		case "/api/v1/accounts/verify_credentials":
			body = `{"id":"52","username":"studio"}`
		case "/api/v2/media":
			body = `{"id":"5","url":"https://local.test/media"}`
		case "/api/v1/statuses":
			body = `{"id":"57"}`
		case "/xrpc/com.atproto.server.createSession":
			body = `{"did":"did:plc:xyz","handle":"studio.test","accessJwt":"test"}`
		case "/xrpc/com.atproto.repo.uploadBlob":
			body = `{"blob":{"ref":{"$link":"mock"}}}`
		case "/xrpc/com.atproto.repo.createRecord":
			body = `{"uri":"at://did:plc:xyz/app.bsky.feed.post/12"}`
		case "/rest/images":
			body = `{"value":{"image":"urn:li:image:ABC","uploadUrl":"https://www.linkedin.com/dms-uploads/ABC"}}`
		case "/dms-uploads/ABC":
			res.StatusCode = 201
		case "/rest/posts":
			res.StatusCode = 201
			res.Header.Set("X-RestLi-Id", "urn:li:share:1234")
		case "/me":
			body = `{"id":"420","category":"Studio"}`
		case "/420/photos":
			body = `{"id":"24","post_id":"420_95"}`
		default:
			t.Errorf("unexpected request to %s", r.URL.Path)
			return nil, errors.New("unexpected request")
		}
		switch r.URL.Path {
		case "/api/v1/statuses", "/xrpc/com.atproto.repo.createRecord", "/rest/posts", "/420/photos":
			sends.Add(1)
			if throttle.Load() || (r.URL.Path == "/420/photos" && sends.Load() <= 4) {
				res.StatusCode = 429
			}
		}
		res.Body = io.NopCloser(strings.NewReader(body))
		return res, nil
	})}
	now := time.Date(2026, 12, 26, 10, 0, 0, 0, time.UTC)
	path := filepath.Join(t.TempDir(), "queue.db")
	db := database(t, path)
	providers := map[string]core.Publisher{
		"linkedin": linkedin{"urn:li:person:abc", "dummy", "202611", client},
		"mastodon": mastodon{endpoint{"https://local.test", "@studio@local.test", "dummy", client}},
		"bluesky":  bluesky{endpoint{"https://local.test", "@studio.test", "dummy", client}},
		"facebook": facebookPage{endpoint{"https://local.test", "Page 420", "dummy", client}, "420"},
	}
	q := core.Queue{Grants: fixtureGrant, Store: publishingdb.New(db), Now: func() time.Time { return now }, Providers: providers}
	all := func() map[string]core.Delivery {
		items, err := q.Store.List(ctx)
		if err != nil {
			t.Fatal(err)
		}
		out := map[string]core.Delivery{}
		for _, item := range items {
			out[item.ID] = item
		}
		return out
	}
	img := photo(t, "png")
	for ch, p := range providers {
		s := core.Snapshot{ID: ch, Project: "Post", Channel: ch, Account: p.Account(), Auto: true, Image: img, Caption: "Lomé", TimeZone: "Africa/Lome", ScheduledAt: now.Add(time.Hour)}
		schedule := func(v core.Snapshot, want error) {
			t.Helper()
			if _, err := q.Schedule(ctx, v); !errors.Is(err, want) {
				t.Fatal(v.ID, err)
			}
		}
		schedule(s, nil)
		s.ID = ch + "-dup"
		schedule(s, core.ErrConflict)
		s.ID = ch + "-cancel"
		s.Caption = "Revoke"
		schedule(s, nil)
		if err := q.Store.Cancel(ctx, s.ID); err != nil {
			t.Fatal(err)
		}
		s.ID = ch + "-late"
		s.ScheduledAt = now
		s.Caption = "Late"
		schedule(s, nil)
		s.ID = ch + "-limit"
		s.ScheduledAt = now.Add(2 * time.Hour)
		s.Caption = "Later"
		schedule(s, nil)
		// Failed insertion must roll back retirement of the first approval.
		if _, err := q.Replace(ctx, ch, s); !errors.Is(err, core.ErrConflict) {
			t.Fatal(err)
		}
		if item := all()[ch]; item.Status != core.Queued || item.ReplacedBy != "" {
			t.Fatal("rollback lost job", item)
		}
	}
	// Stop the app, reopen the file, start only the worker with no clients.
	restart := func() {
		if err := db.Close(); err != nil {
			t.Fatal(err)
		}
		db = database(t, path)
		q.Store = publishingdb.New(db)
	}
	runWorker := func() {
		stop := start(q, 20*time.Millisecond)
		defer stop()
		deadline := time.Now().Add(15 * time.Second)
		for time.Now().Before(deadline) {
			pending := false
			for _, j := range all() {
				if (j.Status == core.Queued || j.Status == core.Sending) && !j.ScheduledAt.After(now) {
					pending = true
				}
			}
			if !pending {
				return
			}
			time.Sleep(20 * time.Millisecond)
		}
		t.Fatal("worker did not finish")
	}
	now = now.Add(time.Hour)
	restart()
	runWorker()
	first := all()
	for ch := range providers {
		if first[ch+"-cancel"].Status != core.Cancelled || first[ch+"-late"].Status != core.Failed {
			t.Fatal(ch, first)
		}
		if ch == "facebook" {
			if first[ch].Status != core.Failed || !strings.Contains(first[ch].Error, "429") {
				t.Fatal(first[ch])
			}
		} else if j := first[ch]; j.Status != core.Published || j.VerifiedAt == nil || j.Receipt == "" {
			t.Fatal(j)
		}
	}
	if sends.Load() != 4 {
		t.Fatal(sends.Load())
	}
	// A fresh approval retries only the failed channel. Concurrent/replayed
	// actions must not replace a successful or already superseded job.
	retry := core.Snapshot{Auto: true, ID: "retry", ScheduledAt: now.Add(time.Minute), Account: "Page 420"}
	if _, err := q.Replace(ctx, "mastodon", retry); !errors.Is(err, core.ErrConflict) {
		t.Fatal(err)
	}
	if _, err := q.Replace(ctx, "facebook", retry); err != nil {
		t.Fatal(err)
	}
	retry.ID = "second"
	if _, err := q.Replace(ctx, "facebook", retry); !errors.Is(err, core.ErrConflict) {
		t.Fatal(err)
	}
	now = now.Add(time.Minute)
	restart()
	runWorker()
	if j := all()["retry"]; j.Status != core.Published || j.VerifiedAt == nil || j.Receipt != "420_95" || sends.Load() != 5 {
		t.Fatal(j, sends.Load())
	}
	for ch, j := range first {
		if j.Status == core.Published {
			after := all()[ch]
			if after.Receipt != j.Receipt || after.VerifiedAt == nil || !after.VerifiedAt.Equal(*j.VerifiedAt) {
				t.Fatal("other receipt changed", after)
			}
		}
	}
	throttle.Store(true)
	now = now.Add(59 * time.Minute)
	restart()
	runWorker()
	for ch := range providers {
		if j := all()[ch+"-limit"]; j.Status != core.Failed || !strings.Contains(j.Error, "429") ||
			j.RetryAt == nil || !j.RetryAt.Equal(now.Add(time.Minute)) {
			t.Fatal(j)
		}
	}
	now = now.Add(-time.Hour)
	restart()
	runWorker()
	if sends.Load() != 9 {
		t.Fatal("clock rollback duplicated sends", sends.Load())
	}
}

func TestWithdrawnAutomationDuringRestart(t *testing.T) {
	p := &fake{account: "@guest"}
	now := time.Now()
	path := filepath.Join(t.TempDir(), "restart.db")
	db := database(t, path)
	q := core.Queue{Grants: fixtureGrant, Store: publishingdb.New(db), Now: func() time.Time { return now }, Providers: map[string]core.Publisher{"mastodon": p}}
	v := core.Snapshot{Channel: "mastodon", Project: "Post", Account: p.Account(), Auto: true, Image: photo(t, "png"), ID: "revoked"}
	if _, err := q.Schedule(t.Context(), v); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	q.Store = publishingdb.New(database(t, path))
	q.CanAutomate = func(context.Context) bool { return false }
	if err := q.Dispatch(t.Context(), "mastodon"); err != nil {
		t.Fatal(err)
	}
	if p.sends.Load() != 0 {
		t.Fatal("revoked approval was sent")
	}
}

func TestPreviousQueueUpgrade(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`CREATE TABLE deliveries(
 id TEXT PRIMARY KEY,
 channel TEXT NOT NULL, project TEXT NOT NULL, scheduled INTEGER NOT NULL,
 caption TEXT NOT NULL, alt TEXT NOT NULL, image TEXT NOT NULL,
 auto INTEGER NOT NULL, account TEXT NOT NULL, consent_at INTEGER,
 status TEXT NOT NULL, receipt TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '',
 updated INTEGER NOT NULL
 );`)
	if err != nil {
		t.Fatal(err)
	}
	img := photo(t, "jpeg")
	due := time.Date(2027, 1, 4, 9, 30, 0, 0, time.UTC)
	_, err = db.Exec(`INSERT INTO deliveries VALUES('legacy','instagram','Older post',?,'Hi','Alt',?,0,'',NULL,'queued','','',?)`, due.UnixMilli(), img, due.UnixMilli())
	if err != nil {
		t.Fatal(err)
	}
	s := publishingdb.New(db)
	for range 2 {
		if err := s.Migrate(); err != nil {
			t.Fatal(err)
		}
		got, err := s.List(t.Context())
		if err != nil || len(got) != 1 || got[0].Status != core.Queued || got[0].TimeZone != "UTC" || got[0].LocalTime != "2027-01-04T09:30" || !got[0].ScheduledAt.Equal(due) {
			t.Fatal(got, err)
		}
		if media, err := s.Media(t.Context(), "legacy"); err != nil || media != img {
			t.Fatal("approved image lost", err)
		}
	}
}
