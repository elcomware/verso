package articles

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/articles"
)

// This recorder operates on values only. Never instantiate an HTTP client,
// even in failure cases.
type cmsRecorder struct {
	t            *testing.T
	grant        dispatchScope
	enabled      bool
	accept       []byte
	observe      []byte
	posts, reads int
	afterPost    func()
}

func (*cmsRecorder) offlineCMS() {}
func (f *cmsRecorder) authorised(_ context.Context, g dispatchScope) bool {
	return f.enabled && f.grant == g
}
func (f *cmsRecorder) exchange(ctx context.Context, g dispatchScope, r request) (int, []byte, error) {
	if !f.authorised(ctx, g) {
		f.t.Fatal("request without exact grant")
	}
	expected := strings.TrimRight(g.Site, "/")
	switch r.Method {
	case "POST":
		f.posts++
		if g.CMS == "wordpress" {
			expected += "/wp-json/wp/v2/posts"
			if r.Body["status"] != "future" || r.Body["date_gmt"] != "2030-11-03T06:30:00" {
				f.t.Fatal("incorrect WordPress schedule")
			}
		} else {
			expected += "/ghost/api/admin/posts/?source=html"
			p := r.Body["posts"].([]map[string]any)[0]
			if p["status"] != "scheduled" || p["published_at"] != "2030-11-03T06:30:00.000Z" {
				f.t.Fatal("incorrect Ghost schedule")
			}
		}
		if r.URL != expected {
			f.t.Fatalf("unexpected POST %s", r.URL)
		}
		if f.afterPost != nil {
			f.afterPost()
		}
		if f.accept == nil {
			return 0, nil, errors.New("uncertain")
		}
		return 201, f.accept, nil
	case "GET":
		f.reads++
		if g.CMS == "wordpress" {
			expected += "/wp-json/wp/v2/posts/42?context=edit"
		} else {
			expected += "/ghost/api/admin/posts/0123456789abcdef01234567/?formats=html"
		}
		if r.URL != expected || r.Body != nil {
			f.t.Fatalf("unexpected read %s", r.URL)
		}
		return 200, f.observe, nil
	default:
		f.t.Fatalf("unexpected %s", r.Method)
		return 0, nil, nil
	}
}

func recorder(t *testing.T, a articles.Article) *cmsRecorder {
	t.Helper()
	g := dispatchFor(a, "publication-7")
	link := a.Site + a.Slug + "/"
	var result any
	if a.CMS == "wordpress" {
		raw := func(text string) map[string]string { return map[string]string{"raw": text} }
		result = map[string]any{
			"id": 42, "status": "future", "link": link, "slug": a.Slug, "date_gmt": "2030-11-03T06:30:00",
			"title": raw(a.Title), "excerpt": raw("A &lt;short&gt; summary"), "content": raw(render(a.Blocks)),
		}
	} else {
		result = map[string]any{"posts": []any{map[string]any{
			"id": "0123456789abcdef01234567", "status": "scheduled", "url": link, "slug": a.Slug,
			"published_at": "2030-11-03T06:30:00.000Z", "title": a.Title, "custom_excerpt": a.Excerpt, "html": render(a.Blocks),
		}}}
	}
	data, err := json.Marshal(result)
	if err != nil {
		t.Fatal(err)
	}
	return &cmsRecorder{t: t, grant: g, enabled: true, accept: data, observe: data}
}

func approved(s *session, cms, id string) articles.Article {
	a := sample(id)
	a.CMS = cms
	a = s.read("PUT", "/"+a.ID, a)
	a = s.decide(a, "submit", "")
	return s.decide(a, "approve", "Reviewer")
}

func attemptState(t *testing.T, s *session, g dispatchScope, want, id string) {
	t.Helper()
	var state, provider string
	err := s.db.QueryRow(`SELECT state,coalesce(provider_id,'') FROM article_attempts WHERE article=? AND revision=? AND snapshot=? AND account=? AND site=? AND cms=?`, g.Article, g.Revision, g.Snapshot[:], g.Account, g.Site, g.CMS).Scan(&state, &provider)
	if err != nil || state != want || provider != id {
		t.Fatalf("%s, %s, %v", state, provider, err)
	}
}

func TestDispatchCreateAndReadBack(t *testing.T) {
	for _, cms := range []string{"wordpress", "ghost"} {
		t.Run(cms, func(t *testing.T) {
			now := start
			db := filepath.Join(t.TempDir(), "studio.db")
			s := setup(t, db, &now, nil)
			a := approved(s, cms, "demo")
			f := recorder(t, a)
			d := dispatch{s.store, func() time.Time { return now }, f}
			ctx := context.Background()
			id, err := d.schedule(ctx, f.grant)
			want := "42"
			if cms == "ghost" {
				want = "0123456789abcdef01234567"
			}
			if err != nil || id != want {
				t.Fatalf("%s %v", id, err)
			}
			attemptState(t, s, f.grant, "scheduled", want)
			// Neither a published receipt nor a queue transition has been fabricated.
			original := s.read("GET", "/demo", nil)
			if original.Summary != a.Summary {
				t.Fatal("manual queue changed")
			}
			s.db.Close()
			s = setup(t, db, &now, nil)
			d.store = s.store
			if _, err = d.schedule(ctx, f.grant); err != errHeld || f.posts != 1 || f.reads != 1 {
				t.Fatal("replayed on restart")
			}
			other := approved(s, cms, "unrelated")
			f.grant = dispatchFor(other, "publication-7")
			if _, err = d.schedule(ctx, f.grant); err != errHeld {
				t.Fatal("accepted a reused remote ID")
			}
			attemptState(t, s, f.grant, "held", "")
		})
	}
}

func TestDispatchNeverRetriesUncertainAttempt(t *testing.T) {
	for _, fault := range []string{"lost", "empty", "wrong ID", "wrong site", "wrong schedule", "wrong status", "wrong content", "withdrawn", "revoked"} {
		t.Run(fault, func(t *testing.T) {
			now := start
			db := filepath.Join(t.TempDir(), "studio.db")
			s := setup(t, db, &now, nil)
			a := approved(s, "wordpress", "demo")
			f := recorder(t, a)
			d := dispatch{s.store, func() time.Time { return now }, f}
			ctx := context.Background()
			id := "42"
			replace := func(before, after string) { f.observe = []byte(strings.ReplaceAll(string(f.observe), before, after)) }
			switch fault {
			case "lost":
				f.accept = nil
				id = ""
			case "empty":
				f.accept = []byte("{}")
				id = ""
			case "wrong ID":
				replace(`"id":42`, `"id":43`)
			case "wrong site":
				replace("/atelier/", "/different/")
			case "wrong schedule":
				replace("06:30:00", "06:31:00")
			case "wrong status":
				replace("future", "publish")
			case "wrong content":
				replace("Meet", "Edited")
			case "withdrawn":
				f.afterPost = func() { s.decide(a, "cancel", "") }
				id = ""
			case "revoked":
				f.afterPost = func() { f.enabled = false }
				id = ""
			}
			if _, err := d.schedule(ctx, f.grant); err != errHeld || f.posts != 1 {
				t.Fatalf("attempt did not hold: %v", err)
			}
			attemptState(t, s, f.grant, "held", id)
			s.db.Close()
			s = setup(t, db, &now, nil)
			d.store = s.store
			f.enabled = true
			if _, err := d.schedule(ctx, f.grant); err == nil || f.posts != 1 {
				t.Fatal("replayed after restart")
			}
			// An edit and fresh approval cannot erase uncertainty about an earlier
			// attempt to schedule the same article.
			doc := s.read("GET", "/demo", nil)
			doc.Title += " (revision)"
			doc = s.read("PUT", "/demo", doc)
			doc = s.decide(doc, "submit", "")
			doc = s.decide(doc, "approve", "Owner")
			f.grant = dispatchFor(doc, "publication-7")
			if _, err := d.schedule(ctx, f.grant); err != errHeld || f.posts != 1 {
				t.Fatal("replayed after new review")
			}
		})
	}
}

func TestDispatchOnlyApprovedAndAuthorised(t *testing.T) {
	now := start
	s := setup(t, ":memory:", &now, nil)
	a := approved(s, "ghost", "demo")
	f := recorder(t, a)
	ctx := context.Background()
	d := dispatch{store: s.store, now: func() time.Time { return now }}
	if _, err := d.schedule(ctx, f.grant); err != access {
		t.Fatal("missing transport was accepted")
	}
	d.fixture = f
	original := f.grant
	for _, change := range []func(*dispatchScope){
		func(g *dispatchScope) { g.Site = "https://different.example.org" },
		func(g *dispatchScope) { g.Revision++ },
		func(g *dispatchScope) { g.Snapshot[0]++ },
		func(g *dispatchScope) { g.CMS = "wordpress" },
	} {
		g := original
		change(&g)
		f.grant = g
		if _, err := d.schedule(ctx, g); err != conflict {
			t.Fatal("grant did not match local approval", err)
		}
	}
	f.grant = original
	wrong := original
	wrong.Account = "other"
	if _, err := d.schedule(ctx, wrong); err != access {
		t.Fatal("account mismatch")
	}
	now = start.Add(59 * time.Minute)
	if _, err := d.schedule(ctx, original); err != previewError {
		t.Fatal("too close to publication")
	}
	now = start
	draft := s.decide(a, "reopen", "")
	f.grant = dispatchFor(draft, original.Account)
	if _, err := d.schedule(ctx, f.grant); err != previewError {
		t.Fatal("unapproved version")
	}
	if f.posts != 0 || f.reads != 0 {
		t.Fatal("unexpected request")
	}
}

func TestDispatchGhostHoldOnUnverifiableRead(t *testing.T) {
	for _, change := range [][2]string{
		{"scheduled", "published"},
		{"0123456789abcdef01234567", "unexpected"},
		{"press.example.org", "unrelated.example.org"},
		{"06:30:00", "08:30:00"},
		{"Meet", "Different"},
	} {
		now := start
		s := setup(t, ":memory:", &now, nil)
		f := recorder(t, approved(s, "ghost", "demo"))
		f.observe = []byte(strings.ReplaceAll(string(f.observe), change[0], change[1]))
		d := dispatch{s.store, func() time.Time { return now }, f}
		if _, err := d.schedule(context.Background(), f.grant); err != errHeld {
			t.Fatal(change, err)
		}
		attemptState(t, s, f.grant, "held", "0123456789abcdef01234567")
	}
}

func TestDispatchSingleReservation(t *testing.T) {
	now := start
	s := setup(t, ":memory:", &now, nil)
	f := recorder(t, approved(s, "wordpress", "demo"))
	d := dispatch{s.store, func() time.Time { return now }, f}
	started, resume := make(chan struct{}), make(chan struct{})
	f.afterPost = func() { close(started); <-resume }
	done := make(chan error, 1)
	go func() { _, err := d.schedule(context.Background(), f.grant); done <- err }()
	select {
	case <-started:
	case err := <-done:
		t.Fatalf("premature return %v", err)
	}
	_, err := d.schedule(context.Background(), f.grant)
	close(resume)
	if got := <-done; got != nil || err != errHeld || f.posts != 1 || f.reads != 1 {
		t.Fatalf("overlapping dispatch %v %v", got, err)
	}
}
