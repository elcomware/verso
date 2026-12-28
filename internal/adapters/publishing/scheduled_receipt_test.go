package publishing

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

// Exercise the same frozen approval on two independent team routes. Every
// request ends in the transport below, including the provider lookup after a
// missing receipt. No configured account, network connection or token is used.
func TestScheduledTeamReceipt(t *testing.T) {
	for _, route := range []teamRoute{
		{"linkedin", "urn:li:organization:421", "urn:li:share:17304", 4},
		{"facebook", "Page 420", "420_95", 2},
	} {
		for _, result := range []string{"receipt", "missing"} {
			t.Run(route.channel+"/"+result, func(t *testing.T) {
				exerciseScheduledRoute(t, route, result == "missing")
			})
		}
	}
}

type teamRoute struct {
	channel, account, receipt string
	expectedCalls             int
}

func exerciseScheduledRoute(t *testing.T, route teamRoute, missing bool) {
	t.Helper()
	ctx := t.Context()
	q, db, job, _ := reviewFixture(t, true)
	approvedAt := q.Now()
	now := approvedAt
	q.Now = func() time.Time { return now }
	job.Channel, job.Account = route.channel, route.account
	job.ScheduledAt = now.Add(time.Hour)
	job.TimeZone, job.LocalTime = "Africa/Lome", "2030-01-05T13:00"
	job.Caption, job.Alt = "Atelier à Lomé", "Invitation au forum"
	png, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(job.Image, "data:image/png;base64,"))
	if err != nil {
		t.Fatal(err)
	}
	wire := scheduledWire{job: job, png: png, receipt: route.receipt, missing: missing}
	client := &http.Client{Transport: linkedInTransport(func(r *http.Request) (*http.Response, error) {
		if r.Body != nil {
			defer r.Body.Close()
		}
		wire.calls++
		if !now.Equal(job.ScheduledAt) && r.Method != http.MethodGet {
			t.Fatal("write outside the scheduled instant", r.Method, r.URL)
		}
		if job.Channel == "linkedin" {
			return wire.linkedIn(t, r), nil
		}
		return wire.facebook(t, r), nil
	})}
	if job.Channel == "linkedin" {
		q.Providers = map[string]core.Publisher{"linkedin": linkedin{job.Account, "fixture", "202611", client}}
	} else {
		q.Providers = map[string]core.Publisher{"facebook": facebookPage{endpoint{"https://local.test", job.Account, "fixture", client}, "420"}}
	}
	grant := fixtureGrant(job.Channel, job.Account)
	q.Grants = func(channel, account string) core.Grant {
		if channel != job.Channel || account != job.Account {
			t.Fatal("wrong grant lookup", channel, account)
		}
		return grant
	}
	reject := func(v core.Snapshot, want error) {
		t.Helper()
		if _, err := q.Schedule(ctx, v); !errors.Is(err, want) {
			t.Fatalf("want %v, got %v", want, err)
		}
		grant = fixtureGrant(job.Channel, job.Account)
	}
	grant.Role = ""
	reject(job, core.ErrGrant)
	grant.Approved = false
	reject(job, core.ErrGrant)
	grant.MediaTypes = []string{"image/jpeg"}
	reject(job, core.ErrMedia)
	refused := job
	refused.Account = ""
	reject(refused, core.ErrConsent)
	refused = job
	refused.Review = &core.ApprovalSource{ProjectID: "source", PageID: "poster", Revision: 6, Audience: "public"}
	reject(refused, core.ErrApproval)
	if _, err := q.Schedule(ctx, job); err != nil {
		t.Fatal(err)
	}
	proof := reviewedItem(t, q, core.Awaiting).Approval.Fingerprint
	if status, err := q.Approve(ctx, job.ID, proof, "Lou", true); err != nil || status != core.Queued {
		t.Fatal("approval", status, err)
	}

	// Reopen the actual database file to exercise persistence across restarts.
	var path string
	if err := db.QueryRow("SELECT file FROM pragma_database_list WHERE name='main'").Scan(&path); err != nil || path == "" {
		t.Fatal("missing queue file", err)
	}
	restart := func() {
		t.Helper()
		if err := db.Close(); err != nil {
			t.Fatal(err)
		}
		db = database(t, path)
		q.Store = publishingdb.New(db)
	}
	dispatch := func(channel string) {
		t.Helper()
		if err := q.Store.Advance(ctx, now); err != nil {
			t.Fatal(err)
		}
		if err := q.Dispatch(ctx, channel); err != nil {
			t.Fatal(err)
		}
	}
	restart()
	now = job.ScheduledAt.Add(-time.Millisecond)
	dispatch(job.Channel)
	reviewedItem(t, q, core.Queued)
	now = job.ScheduledAt
	dispatch("instagram")
	if wire.calls != 0 {
		t.Fatal("early or cross-channel provider access")
	}
	dispatch(job.Channel)
	if wire.posts != 1 || wire.calls != route.expectedCalls {
		t.Fatal("expected one full provider sequence", wire.posts, wire.calls)
	}
	restart()
	now = now.Add(time.Minute)
	dispatch(job.Channel)
	verifiedAt := job.ScheduledAt
	if wire.missing {
		if row := reviewedItem(t, q, core.Unknown); row.Receipt != "" || row.VerifiedAt != nil || row.ManualFallback {
			t.Fatal("uncertain post released", row)
		}
		if _, err := q.Reconcile(ctx, job.ID, "wrong", route.receipt, true); !errors.Is(err, core.ErrReview) {
			t.Fatal("wrong account accepted", err)
		}
		if _, err := q.Reconcile(ctx, job.ID, job.Account, route.receipt, false); !errors.Is(err, core.ErrReview) {
			t.Fatal("missing visual review accepted", err)
		}
		grant.Approved = false
		if _, err := q.Reconcile(ctx, job.ID, job.Account, route.receipt, true); !errors.Is(err, core.ErrGrant) {
			t.Fatal("lookup after revocation", err)
		}
		grant.Approved = true
		if wire.reads != 0 {
			t.Fatal("lookup without consent or current access")
		}
		for _, fault := range []string{"author", "media", "receipt", "time"} {
			wire.fault = fault
			out, err := q.Reconcile(ctx, job.ID, job.Account, route.receipt, true)
			if err != nil || out.Status != core.Unknown || out.Receipt != "" {
				t.Fatal(fault, out, err)
			}
			if row := reviewedItem(t, q, core.Unknown); row.Receipt != "" || row.VerifiedAt != nil {
				t.Fatal("incorrect match", fault, row)
			}
		}
		wire.fault = ""
		out, err := q.Reconcile(ctx, job.ID, job.Account, route.receipt, true)
		if err != nil || out.Status != core.Published || out.Receipt != route.receipt || wire.reads != 5 {
			t.Fatal("missing verified receipt", out, wire.reads, err)
		}
		verifiedAt = now
	}
	calls := wire.calls
	if _, err := q.Reconcile(ctx, job.ID, job.Account, route.receipt, true); !errors.Is(err, core.ErrConflict) {
		t.Fatal("reconciled twice", err)
	}
	if _, err := db.Exec("UPDATE projects SET revision=8 WHERE id='source'"); err != nil {
		t.Fatal(err)
	}
	restart()
	now = now.Add(time.Hour)
	dispatch(job.Channel)
	row := reviewedItem(t, q, core.Published)
	a := row.Approval
	if row.ID != job.ID || row.Project != job.Project || row.Caption != job.Caption || row.Alt != job.Alt ||
		row.Channel != job.Channel || row.Account != job.Account || !row.ScheduledAt.Equal(job.ScheduledAt) || row.LocalTime != job.LocalTime ||
		row.Receipt != route.receipt || row.VerifiedAt == nil || !row.VerifiedAt.Equal(verifiedAt) ||
		a.ApprovalSource != *job.Review || a.Fingerprint != proof || a.Output != "image/png" || a.Channel != job.Channel || a.Account != job.Account ||
		a.Approver != "Lou" || a.ApprovedAt == nil || !a.ApprovedAt.Equal(approvedAt) || a.InvalidatedAt != nil {
		t.Fatalf("receipt detached from original approved revision: %+v, %+v", row, a)
	}
	if wire.posts != 1 || wire.calls != calls {
		t.Fatal("automatic retry or repeated lookup", wire.posts, wire.calls, calls)
	}
}

type scheduledWire struct {
	job                 core.Snapshot
	png                 []byte
	receipt, fault      string
	missing             bool
	calls, posts, reads int
	ready               bool
}

// Supply conflicting provider evidence one field at a time. An operator's
// candidate is only a lookup hint until the provider confirms the match.
func (w *scheduledWire) evidence(author, media string) (string, string, string, time.Time) {
	w.reads++
	id, created := w.receipt, w.job.ScheduledAt
	switch w.fault {
	case "author":
		author += "9"
	case "media":
		media += "9"
	case "receipt":
		id += "9"
	case "time":
		created = created.Add(-time.Hour)
	}
	return id, author, media, created
}

func (w *scheduledWire) linkedIn(t *testing.T, r *http.Request) *http.Response {
	t.Helper()
	const upload = "https://www.linkedin.com/dms-uploads/ABC"
	switch r.Method + " " + r.URL.String() {
	case "POST " + linkedinAPI + "images?action=initializeUpload":
		var init struct{ InitializeUploadRequest struct{ Owner string } }
		if json.NewDecoder(r.Body).Decode(&init) != nil || init.InitializeUploadRequest.Owner != w.job.Account {
			t.Fatal("wrong image owner")
		}
		return fixtureResponse(200, `{"value":{"image":"urn:li:image:ABC","uploadUrl":"`+upload+`"}}`, "")
	case "PUT " + upload:
		b, err := io.ReadAll(r.Body)
		if err != nil || r.Header.Get("Content-Type") != "image/png" || !bytes.Equal(b, w.png) {
			t.Fatal("changed PNG upload", err)
		}
		return fixtureResponse(201, "", "")
	case "GET " + linkedinAPI + "images/urn%3Ali%3Aimage%3AABC":
		if w.calls != 3 {
			t.Fatal("LinkedIn media check must follow initialisation and upload")
		}
		w.ready = true
		return fixtureResponse(200, `{"id":"urn:li:image:ABC","owner":"urn:li:organization:421","status":"AVAILABLE"}`, "")
	case "POST " + linkedinAPI + "posts":
		w.posts++
		var post struct {
			Author, Commentary string
			Content            struct{ Media struct{ ID, AltText string } }
		}
		if !w.ready || json.NewDecoder(r.Body).Decode(&post) != nil || post.Author != w.job.Account || post.Commentary != w.job.Caption || post.Content.Media.ID != "urn:li:image:ABC" || post.Content.Media.AltText != w.job.Alt {
			t.Fatal("changed LinkedIn post", post)
		}
		res := fixtureResponse(201, "", "")
		if !w.missing {
			res.Header.Set("X-RestLi-Id", w.receipt)
		}
		return res
	case "GET " + linkedinAPI + "posts/urn%3Ali%3Ashare%3A17304":
		id, author, media, created := w.evidence(w.job.Account, "urn:li:image:ABC")
		return fixtureResponse(200, fmt.Sprintf(`{"id":%q,"author":%q,"createdAt":%d,"lifecycleState":"PUBLISHED","content":{"media":{"id":%q}}}`, id, author, created.UnixMilli(), media), "")
	}
	t.Fatal("unexpected LinkedIn request", r.Method, r.URL)
	return nil
}

func (w *scheduledWire) facebook(t *testing.T, r *http.Request) *http.Response {
	t.Helper()
	switch r.Method + " " + r.URL.Path {
	case "GET /me":
		w.ready = true
		return fixtureResponse(200, `{"id":"420","category":"Studio"}`, "")
	case "POST /420/photos":
		w.posts++
		file, header, err := r.FormFile("source")
		if err != nil {
			t.Fatal(err)
		}
		defer file.Close()
		b, err := io.ReadAll(file)
		if err != nil || !w.ready || header.Header.Get("Content-Type") != "image/png" || !bytes.Equal(w.png, b) ||
			r.FormValue("caption") != w.job.Caption || r.FormValue("alt_text_custom") != w.job.Alt || r.FormValue("published") != "true" {
			t.Fatal("changed Page payload", err)
		}
		if w.missing {
			return fixtureResponse(200, `{"id":"24"}`, "")
		}
		return fixtureResponse(200, `{"id":"24","post_id":"420_95"}`, "")
	case "GET /420_95":
		id, author, media, created := w.evidence("420", "photo")
		return fixtureResponse(200, fmt.Sprintf(`{"id":%q,"message":%q,"is_published":true,"from":{"id":%q},"created_time":%q,"attachments":{"data":[{"media_type":%q}]}}`, id, w.job.Caption, author, created.Format(time.RFC3339), media), "")
	}
	t.Fatal("unexpected Page request", r.Method, r.URL)
	return nil
}

// The Page identity read and the write are separate operations. Permissions
// can change between them. Neither another destination nor a second poll can turn
// such a refusal into a retry or a successful post.
func TestFacebookScheduledRefusal(t *testing.T) {
	for _, tc := range []struct {
		change string
		want   string
	}{
		{"page", "Facebook Page verification failed"},
		{"profile", "Facebook Page verification failed"},
		{"role", core.ErrGrant.Error()},
		{"scope", core.ErrGrant.Error()},
		{"expiry", core.ErrGrant.Error()},
		{"grant", core.ErrGrant.Error()},
		{"media", core.ErrMedia.Error()},
		{"plan", core.ErrAccess.Error()},
	} {
		t.Run(tc.change, func(t *testing.T) {
			q, db, job, _ := reviewFixture(t, true)
			ctx := t.Context()
			now := q.Now()
			q.Now = func() time.Time { return now }
			job.Channel, job.Account = "facebook", "Page 420"
			job.ScheduledAt = now.Add(time.Hour)
			g := fixtureGrant(job.Channel, job.Account)
			q.Grants = func(string, string) core.Grant { return g }
			plan := true
			q.CanAutomate = func(context.Context) bool { return plan }
			reads := 0
			wire := graphTransport(func(r *http.Request) (*http.Response, error) {
				if r.Method != "GET" || r.URL.Path != "/me" || r.URL.Query().Get("fields") != "id,category" {
					t.Fatalf("unexpected request after %s change: %s %s", tc.change, r.Method, r.URL.Path)
				}
				reads++
				switch tc.change {
				case "page":
					return fixtureResponse(200, `{"id":"421","category":"Studio"}`, ""), nil
				case "profile":
					return fixtureResponse(200, `{"id":"420"}`, ""), nil
				case "role":
					g.Role = "viewer"
				case "scope":
					g.Permissions = []string{"pages_read_engagement", "pages_show_list"}
				case "expiry":
					g.ExpiresAt = now
				case "grant":
					g.Approved = false
				case "media":
					g.MediaTypes = []string{"image/jpeg"}
				case "plan":
					plan = false
				}
				return fixtureResponse(200, `{"id":"420","category":"Studio"}`, ""), nil
			})
			q.Providers = map[string]core.Publisher{job.Channel: facebookPage{endpoint{"https://local.test", job.Account, "fixture", &http.Client{Transport: wire}}, "420"}}
			if _, err := q.Schedule(ctx, job); err != nil {
				t.Fatal(err)
			}
			approval := reviewedItem(t, q, core.Awaiting).Approval
			if _, err := q.Approve(ctx, job.ID, approval.Fingerprint, "Lou", true); err != nil {
				t.Fatal(err)
			}
			now = job.ScheduledAt
			for _, channel := range []string{"instagram", "facebook", "facebook"} {
				if err := q.Dispatch(ctx, channel); err != nil {
					t.Fatal(err)
				}
			}
			var attempts int
			if err := db.QueryRow("SELECT count(*) FROM delivery_attempts WHERE id=?", job.ID).Scan(&attempts); err != nil {
				t.Fatal(err)
			}
			got := reviewedItem(t, q, core.Failed)
			if reads != 1 || attempts != 0 || got.Receipt != "" || got.VerifiedAt != nil || !strings.HasPrefix(got.Error, tc.want) {
				t.Fatalf("reads=%d attempts=%d delivery=%+v", reads, attempts, got)
			}
		})
	}
}
