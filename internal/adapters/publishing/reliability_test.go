package publishing

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

func fixtureResponse(code int, body string, delay string) *http.Response {
	header := make(http.Header)
	if delay != "" {
		header.Set("Retry-After", delay)
	}
	return &http.Response{StatusCode: code, Header: header, Body: io.NopCloser(strings.NewReader(body))}
}

func delivery(t *testing.T, q core.Queue, id string) core.Delivery {
	t.Helper()
	rows, err := q.Store.List(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range rows {
		if row.ID == id {
			return row
		}
	}
	t.Fatal("missing delivery", id)
	return core.Delivery{}
}

func TestThrottleHoldsOnlyAffectedAccountAndNeverReplays(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 26, 10, 0, 0, 0, time.UTC)
	path := filepath.Join(t.TempDir(), "cooldown.db")
	db := database(t, path)
	posts := 0
	client := &http.Client{Transport: linkedInTransport(func(r *http.Request) (*http.Response, error) {
		switch r.URL.Path {
		case "/me":
			return fixtureResponse(200, `{"id":"420","category":"Test"}`, ""), nil
		case "/420/photos":
			posts++
			switch posts {
			case 1:
				return fixtureResponse(429, "provider secret", "120"), nil
			case 2:
				return fixtureResponse(429, "private", "invalid"), nil
			case 3:
				return fixtureResponse(429, "", now.Add(3*time.Minute).Format(http.TimeFormat)), nil
			case 4:
				return fixtureResponse(200, `{"id":"67","post_id":"420_67"}`, ""), nil
			}
		}
		t.Fatal("unexpected request", r.URL.Path)
		return nil, nil
	})}
	p := facebookPage{endpoint{"https://local.test", "Page 420", "dummy", client}, "420"}
	q := core.Queue{Grants: fixtureGrant, Store: publishingdb.New(db), Now: func() time.Time { return now }, Providers: map[string]core.Publisher{"facebook": p}}
	v := core.Snapshot{Project: "Launch", Auto: true, Channel: "facebook", Account: p.Account(), Image: photo(t, "png")}
	for _, id := range []string{"a", "b", "c", "d"} {
		v.ID = id
		v.Caption = id
		if _, err := q.Schedule(ctx, v); err != nil {
			t.Fatal(err)
		}
	}
	dispatch := func() {
		t.Helper()
		if err := q.Dispatch(ctx, v.Channel); err != nil {
			t.Fatal(err)
		}
	}
	for i, delay := range []time.Duration{2 * time.Minute, 2 * time.Minute, 3 * time.Minute} {
		dispatch()
		id := string(rune('a' + i))
		item := delivery(t, q, id)
		if posts != i+1 || item.Status != core.Failed || item.RetryAt == nil || !item.RetryAt.Equal(now.Add(delay)) || strings.Contains(item.Error, "secret") {
			t.Fatalf("bad hold for %s: %#v (%d sends)", id, item, posts)
		}
		if _, err := q.Replace(ctx, id, core.Snapshot{ID: "retry", Account: v.Account, Auto: true, ScheduledAt: now.Add(time.Second)}); !errors.Is(err, core.ErrCooldown) {
			t.Fatal("early retry", err)
		}
		if delivery(t, q, id).ReplacedBy != "" {
			t.Fatal("failed retry retired the approved job")
		}
		if i == 0 {
			// A different account and a different channel retain their normal schedule.
			other := &fake{account: "Page 901"}
			q.Providers["facebook"] = other
			next := v
			next.Account = other.account
			next.ID = "other"
			if _, err := q.Schedule(ctx, next); err != nil {
				t.Fatal(err)
			}
			dispatch()
			if other.sends.Load() != 1 {
				t.Fatal("other account was frozen")
			}
			q.Providers["facebook"] = p
			next.Auto = false
			next.Channel = "instagram"
			next.ID = "manual"
			if item, err := q.Schedule(ctx, next); err != nil || item.Status != core.Manual {
				t.Fatal("unrelated manual", err)
			}
		}
		if err := db.Close(); err != nil {
			t.Fatal(err)
		}
		db = database(t, path)
		q.Store = publishingdb.New(db)
		now = now.Add(delay - time.Millisecond)
		dispatch()
		if posts != i+1 {
			t.Fatal("early write after restart", posts)
		}
		now = now.Add(time.Millisecond)
	}
	dispatch()
	dispatch()
	if posts != 4 || delivery(t, q, "d").Receipt != "420_67" || delivery(t, q, "a").Status != core.Failed {
		t.Fatal("automatic replay", posts)
	}
}

func TestTimeoutRequiresProviderReviewBeforeHandoff(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 26, 10, 0, 0, 0, time.UTC)
	path := filepath.Join(t.TempDir(), "uncertain.db")
	db := database(t, path)
	writes, reads := 0, 0
	client := &http.Client{Transport: linkedInTransport(func(r *http.Request) (*http.Response, error) {
		switch r.URL.Path {
		case "/api/v1/accounts/verify_credentials":
			return fixtureResponse(200, `{"id":"52","username":"studio"}`, ""), nil
		case "/api/v2/media":
			return fixtureResponse(200, `{"id":"17","url":"https://local.test/17"}`, ""), nil
		case "/api/v1/statuses":
			if r.Method != "POST" || r.Header.Get("Idempotency-Key") != "first" {
				t.Fatal("missing original idempotency key")
			}
			writes++
			return nil, context.DeadlineExceeded
		case "/api/v1/statuses/123":
			if r.Method != "GET" || r.Header.Get("Authorization") != "" {
				t.Fatal("unexpected write or credential")
			}
			reads++
			switch reads {
			case 1:
				return fixtureResponse(404, "not found", ""), nil
			case 2:
				return fixtureResponse(429, "private debug", "30"), nil
			}
			return fixtureResponse(200, `{"id":"123","visibility":"public","account":{"acct":"studio"},"created_at":"2026-12-26T10:00:05Z","media_attachments":[{"id":"17"}]}`, ""), nil
		}
		t.Fatal("unexpected request", r.URL.Path)
		return nil, nil
	})}
	p := mastodon{endpoint{"https://local.test", "@studio@local.test", "dummy", client}}
	q := core.Queue{Grants: fixtureGrant, Store: publishingdb.New(db), Providers: map[string]core.Publisher{"mastodon": p}, Now: func() time.Time { return now }}
	v := core.Snapshot{Project: "Launch", Caption: "Hello", Alt: "Sample", Channel: "mastodon", Auto: true, Account: p.Account(), ID: "first", Image: photo(t, "jpeg")}
	if _, err := q.Schedule(ctx, v); err != nil {
		t.Fatal(err)
	}
	now = now.Add(time.Second)
	v.ID = "rapid"
	if _, err := q.Schedule(ctx, v); !errors.Is(err, core.ErrConflict) {
		t.Fatal("immediate duplicate", err)
	}
	for _, manual := range []bool{false, true} {
		next := v
		next.Auto = !manual
		next.ID = "later"
		next.ScheduledAt = now.Add(time.Hour)
		if manual {
			next.ID = "handoff"
			next.ScheduledAt = now.Add(2 * time.Hour)
		}
		if _, err := q.Schedule(ctx, next); err != nil {
			t.Fatal(err)
		}
	}
	if err := q.Dispatch(ctx, v.Channel); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	db = database(t, path)
	q.Store = publishingdb.New(db)
	if delivery(t, q, "first").Status != core.Unknown || delivery(t, q, "later").Status != core.Cancelled || delivery(t, q, "handoff").Status != core.Cancelled {
		t.Fatal("missing duplicate hold")
	}
	for _, auto := range []bool{true, false} {
		v.Auto = auto
		v.ID = "replacement"
		v.Project = "Another label"
		v.ScheduledAt = now.Add(3 * time.Hour)
		if _, err := q.Schedule(ctx, v); !errors.Is(err, core.ErrPending) {
			t.Fatal("duplicate permitted", auto, err)
		}
	}
	if _, err := q.Store.Media(ctx, "handoff"); !errors.Is(err, core.ErrPending) {
		t.Fatal("manual download permitted", err)
	}
	if _, err := q.Replace(ctx, "first", core.Snapshot{ID: "new", Auto: true, Account: p.Account(), ScheduledAt: now.Add(time.Hour)}); !errors.Is(err, core.ErrConflict) {
		t.Fatal("uncertain replacement", err)
	}
	mux := http.NewServeMux()
	register(mux, q)
	const check = "/api/deliveries/first/reconcile"
	data := map[string]any{"account": p.Account(), "receipt": "123"}
	api(t, mux, "POST", check, data, 400)
	data["reviewedMedia"] = true
	data["account"] = "@someone"
	api(t, mux, "POST", check, data, 400)
	if reads != 0 {
		t.Fatal("read without review or matching account")
	}
	data["account"] = p.Account()
	for _, want := range []int{200, 200, 429} {
		api(t, mux, "POST", check, data, want)
		if item := delivery(t, q, "first"); item.CheckedAt == nil || item.Status != core.Unknown || item.Receipt != "" || item.VerifiedAt != nil {
			t.Fatal("unverified", item)
		}
	}
	if reads != 2 {
		t.Fatal("read during hold")
	}
	now = now.Add(time.Minute)
	api(t, mux, "POST", check, data, 200)
	api(t, mux, "POST", check, data, 409)
	item := delivery(t, q, "first")
	if item.Status != core.Published || item.Receipt != "123" || item.VerifiedAt == nil || !item.VerifiedAt.Equal(now) {
		t.Fatal(item)
	}
	var checks int
	if err := db.QueryRow(`SELECT COUNT(*) FROM delivery_checks WHERE delivery='first'`).Scan(&checks); err != nil || checks != 3 {
		t.Fatal("audit record", checks, err)
	}
	now = now.Add(2 * time.Hour)
	if err := q.Store.Advance(ctx, now); err != nil {
		t.Fatal(err)
	}
	if err := q.Dispatch(ctx, v.Channel); err != nil {
		t.Fatal(err)
	}
	if due, err := q.Store.Due(ctx); err != nil || due != 0 || writes != 1 || reads != 3 {
		t.Fatal("replayed", due, writes, reads, err)
	}
}

func TestReadOnlyReceiptEvidence(t *testing.T) {
	now := time.Date(2026, 12, 26, 10, 0, 0, 0, time.UTC)
	var response string
	calls := 0
	client := &http.Client{Transport: linkedInTransport(func(r *http.Request) (*http.Response, error) {
		if r.Method != http.MethodGet {
			t.Fatalf("unexpected %s", r.Method)
		}
		calls++
		return fixtureResponse(200, response, ""), nil
	})}
	base := endpoint{"https://local.test", "@studio@local.test", "dummy", client}
	cases := []struct {
		adapter                              core.Verifier
		receipt, author, media, match, wrong string
	}{
		{mastodon{base}, "73", "studio", "17", `{"id":"73","visibility":"public","account":{"acct":"studio"},"created_at":"2026-12-26T10:00:05Z","media_attachments":[{"id":"17"}]}`, "17"},
		{linkedin{"urn:li:organization:420", "dummy", "202611", client}, "urn:li:share:123", "urn:li:organization:420", "urn:li:image:AB", fmt.Sprintf(`{"id":"urn:li:share:123","author":"urn:li:organization:420","createdAt":%d,"lifecycleState":"PUBLISHED","content":{"media":{"id":"urn:li:image:AB"}}}`, now.UnixMilli()), "image:AB"},
		{bluesky{base}, "at://did:plc:abc/app.bsky.feed.post/65", "did:plc:abc", "bafy123", `{"uri":"at://did:plc:abc/app.bsky.feed.post/65","value":{"createdAt":"2026-12-26T10:00:03Z","text":"Hi","embed":{"images":[{"alt":"Portrait","image":{"ref":{"$link":"bafy123"}}}]}}}`, "bafy123"},
		{facebookPage{base, "420"}, "420_666", "420", "", `{"id":"420_666","message":"Hi","is_published":true,"from":{"id":"420"},"created_time":"2026-12-26T10:00:05+0000","attachments":{"data":[{"media_type":"photo"}]}}`, "photo"},
	}
	for _, tc := range cases {
		t.Run(tc.receipt, func(t *testing.T) {
			response = tc.match
			if !json.Valid([]byte(response)) {
				t.Fatal("bad fixture")
			}
			r := core.Review{Attempt: core.Attempt{Author: tc.author, Media: tc.media, At: now}, Caption: "Hi", Alt: "Portrait"}
			before := calls
			check := func(id string, match bool) {
				t.Helper()
				out := tc.adapter.Verify(t.Context(), r, id)
				if match != (out.Status == core.Published && out.Receipt == id) || !match && out.Status != core.Unknown {
					t.Fatal("wrong result", out)
				}
			}
			check(tc.receipt+"?extra", false)
			if before != calls {
				t.Fatal("malformed receipt issued request")
			}
			check(tc.receipt, true)
			response = strings.ReplaceAll(tc.match, tc.wrong, "wrong")
			check(tc.receipt, false)
			response = tc.match
			r.At = now.Add(-time.Hour)
			check(tc.receipt, false)
			r.At = now
			r.Author = "someone-else"
			check(tc.receipt, false)
		})
	}
}

func TestStaleAttemptAndDuplicateReceiptStayHeld(t *testing.T) {
	ctx := t.Context()
	now := time.Date(2026, 12, 26, 11, 0, 0, 0, time.UTC)
	db := database(t, ":memory:")
	s := publishingdb.New(db)
	q := core.Queue{Grants: fixtureGrant, Store: s, Providers: map[string]core.Publisher{"facebook": &fake{account: "Page 420"}}, Now: func() time.Time { return now }}
	v := core.Snapshot{Channel: "facebook", Account: "Page 420", Auto: true, Image: photo(t, "png"), Project: "Post"}
	for _, id := range []string{"original", "reused", "crashed"} {
		v.ID = id
		v.Caption = id
		if _, err := q.Schedule(ctx, v); err != nil {
			t.Fatal(err)
		}
		if _, err := s.Claim(ctx, v.Channel, now); err != nil {
			t.Fatal(err)
		}
		attempt := core.Attempt{At: now, Author: "420"}
		if err := s.RecordAttempt(ctx, id, attempt); err != nil {
			t.Fatal(err)
		}
		if err := s.RecordAttempt(ctx, id, attempt); !errors.Is(err, core.ErrConflict) {
			t.Fatal("second write permitted", err)
		}
		if id != "crashed" {
			if err := s.Finish(ctx, id, core.Outcome{Status: core.Published, Receipt: "420_123"}, now); err != nil {
				t.Fatal(err)
			}
		}
	}
	if delivery(t, q, "original").Status != core.Published || delivery(t, q, "reused").Status != core.Unknown {
		t.Fatal("receipt reused")
	}
	v.ID = "handoff"
	v.Auto = false
	v.Image = strings.Replace(v.Image, "base64,", "base64,\r\n", 1)
	if _, err := q.Schedule(ctx, v); !errors.Is(err, core.ErrPending) {
		t.Fatal("handoff when in flight", err)
	}
	now = now.Add(3 * time.Minute)
	if err := s.Advance(ctx, now); err != nil {
		t.Fatal(err)
	}
	if r, err := s.ForReview(ctx, "crashed", now); err != nil || r.Author != "420" || r.Caption != "crashed" {
		t.Fatal("missing crash evidence", r, err)
	}
	if _, err := q.Schedule(ctx, v); !errors.Is(err, core.ErrPending) {
		t.Fatal("handoff after crash", err)
	}
	if err := s.RecordReview(ctx, "crashed", core.Outcome{Status: core.Published, Receipt: "420_123"}, now); !errors.Is(err, core.ErrConflict) {
		t.Fatal("receipt accepted again", err)
	}
	j := delivery(t, q, "crashed")
	if j.CheckedAt == nil || j.Status != core.Unknown || j.Receipt != "" {
		t.Fatal(j)
	}
}
