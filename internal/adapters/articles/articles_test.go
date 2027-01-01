package articles

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	usecase "github.com/elcomware/verso/internal/application/editorial"
	"github.com/elcomware/verso/internal/domain/articles"
	"github.com/elcomware/verso/internal/domain/plans"
	sqlite "github.com/elcomware/verso/internal/infrastructure/database/editorial"

	_ "modernc.org/sqlite"
)

type session struct {
	t     *testing.T
	db    *sql.DB
	mux   *http.ServeMux
	store *sqlite.Store
}

func setup(t *testing.T, path string, clock *time.Time, rules plans.Source) *session {
	t.Helper()
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	store, err := sqlite.Open(db)
	if err != nil {
		t.Fatal(err)
	}
	s := &session{t, db, http.NewServeMux(), store}
	h := handler{usecase.Service{Store: store, Now: func() time.Time { return *clock }, Rules: rules}}
	h.mount(s.mux)
	return s
}

func (s *session) call(method, path string, input any, want int) []byte {
	s.t.Helper()
	var body bytes.Buffer
	if input != nil {
		if err := json.NewEncoder(&body).Encode(input); err != nil {
			s.t.Fatal(err)
		}
	}
	req := httptest.NewRequest(method, "/api/articles"+path, &body)
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	s.mux.ServeHTTP(rec, req)
	if rec.Code != want || rec.Header().Get("Cache-Control") != "no-store" {
		s.t.Fatalf("%s %s: got %d, want %d, %.256s", method, path, rec.Code, want, rec.Body.String())
	}
	if want != 200 {
		var p problem
		if json.Unmarshal(rec.Body.Bytes(), &p) != nil || p.Code == "" || p.Message == "" {
			s.t.Fatalf("error reply missing: %s", rec.Body.String())
		}
	}
	return rec.Body.Bytes()
}

func (s *session) read(method, path string, input any) articles.Article {
	s.t.Helper()
	raw := s.call(method, path, input, 200)
	var a articles.Article
	if json.Unmarshal(raw, &a) != nil || a.ID == "" || a.Blocks == nil {
		s.t.Fatalf("%s %s invalid article: %.256s", method, path, raw)
	}
	return a
}

func (s *session) decide(a articles.Article, action, by string) articles.Article {
	s.t.Helper()
	return s.read("POST", "/"+a.ID+"/"+action, articles.Decision{Revision: a.Revision, By: by})
}

func (s *session) due(want int) {
	s.t.Helper()
	var result struct {
		Due int `json:"due"`
	}
	b := s.call("GET", "/due", nil, 200)
	if json.Unmarshal(b, &result) != nil || result.Due != want {
		s.t.Fatalf("want %d due, got %s", want, b)
	}
}

func sample(id string) articles.Article {
	return articles.Article{
		Summary: articles.Summary{ID: id, Title: "Catalogue de Lomé", Excerpt: "A <short> summary", Site: "https://press.example.org/atelier/", CMS: "wordpress", Slug: "notre-atelier", ScheduledAt: "2030-11-03T01:30:00-05:00", Zone: "America/New_York"},
		Blocks: []articles.Block{
			{ID: "a", Kind: "h2", Text: "Lomé & Accra"},
			{ID: "b", Kind: "paragraph", Text: "Meet **Sam** and *Alex*.\n[RSVP](https://press.example.org/r?one=1&two=2)"},
			{ID: "c", Kind: "h3", Text: " Today "},
			{ID: "d", Kind: "quote", Text: "<Time>"},
			{ID: "e", Kind: "list", Text: " A\n\nB \n"},
			{ID: "f", Kind: "image", URL: "https://press.example.org/pic.png", Alt: "A & B", Caption: "Photo courtesy of Pierre"},
			{ID: "g", Kind: "button", Text: "Join", URL: "https://press.example.org/join"},
		},
	}
}

var start = time.Date(2030, 11, 3, 5, 30, 0, 0, time.UTC)

func TestArticleApprovalAndManualHandoff(t *testing.T) {
	now := start
	path := filepath.Join(t.TempDir(), "articles.db")
	s := setup(t, path, &now, nil)
	a := sample("demo")
	a.Status, a.By, a.Receipt = "confirmed", "Spoof", "https://press.example.org/spoof"
	a = s.read("PUT", "/demo", a)
	if a.Revision != 1 || a.ScheduledAt != "2030-11-03T06:30:00Z" || a.Status != "draft" || a.By != "" || a.Receipt != "" {
		t.Fatal(a.Summary)
	}
	s.call("PUT", "/demo", sample("demo"), 409)
	s.call("GET", "/demo/wordpress?revision=1", nil, 409)
	s.call("POST", "/demo/approve", articles.Decision{Revision: 1, By: "Reviewer"}, 409)
	a = s.decide(a, "submit", "")
	if a.Revision != 2 || a.Status != "awaiting" {
		t.Fatal(a.Summary)
	}
	s.call("POST", "/demo/approve", articles.Decision{Revision: 1, By: "Old tab"}, 409)
	s.call("POST", "/demo/approve", articles.Decision{Revision: 2, By: " "}, 400)
	s.call("POST", "/demo/confirm", articles.Decision{Revision: 2}, 409)
	s.call("GET", "/demo/wordpress?revision=2", nil, 409)
	a = s.decide(a, "approve", "  J. Doe  ")
	if a.Revision != 3 || a.Status != "queued" || a.By != "J. Doe" {
		t.Fatal(a.Summary)
	}
	s.due(0)
	s.call("DELETE", "/demo?revision=3", nil, 409)
	s.call("GET", "/demo/ghost?revision=3", nil, 409)
	s.call("GET", "/demo/wordpress?revision=2", nil, 409)
	s.call("GET", "/demo/wordpress", nil, 400)
	s.call("GET", "/demo/wordpress?revision=3", nil, 200)
	s.call("POST", "/demo/confirm", articles.Decision{Revision: 3}, 400)
	s.db.Close()
	s = setup(t, path, &now, nil)
	got := s.read("GET", "/demo", nil)
	if got.Summary != a.Summary || !reflect.DeepEqual(got.Blocks, a.Blocks) {
		t.Fatal("article changed on restart")
	}
	raw := s.call("GET", "", nil, 200)
	var list []articles.Summary
	if json.Unmarshal(raw, &list) != nil || len(list) != 1 || list[0] != a.Summary || bytes.Contains(raw, []byte("blocks")) {
		t.Fatalf("list %s", raw)
	}
	other := setup(t, ":memory:", &now, nil)
	other.call("GET", "/demo", nil, 404)
	other.due(0)
	now = start.Add(59 * time.Minute)
	s.call("GET", "/demo/wordpress?revision=3", nil, 409)
	s.due(0)
	now = start.Add(time.Hour)
	s.due(1)
	s.call("POST", "/demo/confirm", articles.Decision{Revision: 3, Receipt: "https://other.example.org/wrong"}, 400)
	receipt := "https://press.example.org/atelier/notre-atelier/"
	a = s.read("POST", "/demo/confirm", articles.Decision{Revision: 3, Receipt: receipt})
	if a.Status != "confirmed" || a.Revision != 4 || a.By != "J. Doe" || a.Receipt != receipt {
		t.Fatal(a.Summary)
	}
	s.due(0)
	s.call("POST", "/demo/confirm", articles.Decision{Revision: 4}, 409)
	s.call("GET", "/demo/wordpress?revision=4", nil, 409)
	s.call("DELETE", "/demo?revision=4", nil, 409)
	s.call("PUT", "/demo", a, 409)
}

func TestEditsInvalidateApprovalAndDeleteRetiresID(t *testing.T) {
	now := start
	s := setup(t, ":memory:", &now, nil)
	a := sample("a")
	a.CMS = "manual"
	a.ScheduledAt = now.Add(-time.Minute).Format(time.RFC3339)
	a = s.read("PUT", "/a", a)
	a = s.decide(a, "submit", "")
	a = s.decide(a, "approve", "Reviewer")
	s.due(1)
	a.Site = "https://another.example.org/"
	a.Blocks[1].Text = "New version"
	a = s.read("PUT", "/a", a)
	if a.By != "" || a.Status != "draft" || a.Revision != 4 {
		t.Fatal(a.Summary)
	}
	s.call("POST", "/a/confirm", articles.Decision{Revision: 3}, 409)
	s.call("POST", "/a/confirm", articles.Decision{Revision: 4}, 409)
	s.due(0)
	a = s.decide(a, "submit", "")
	a = s.decide(a, "reopen", "")
	a = s.decide(a, "submit", "")
	a = s.decide(a, "approve", "Reviewer")
	a = s.decide(a, "cancel", "")
	if a.By != "" || a.Status != "cancelled" {
		t.Fatal(a.Summary)
	}
	s.due(0)
	a = s.decide(a, "reopen", "")
	s.call("DELETE", "/a?revision=1", nil, 409)
	s.call("DELETE", fmt.Sprintf("/a?revision=%d", a.Revision), nil, 200)
	s.call("GET", "/a", nil, 404)
	s.call("PUT", "/a", sample("a"), 409)
	var retired int
	if err := s.db.QueryRow("SELECT count(*) FROM articles WHERE blocks IS NULL AND summary IS NULL").Scan(&retired); err != nil || retired != 1 {
		t.Fatal("deleted content not cleared")
	}
}

func TestPlanAdmissionAndConcurrentApproval(t *testing.T) {
	now := start
	rules := plans.Rules{"queue": 1, "publish.schedule": 1, "publish.manual": 1, "network.wordpress": 1}
	s := setup(t, ":memory:", &now, func(context.Context) plans.Rules { return rules })
	a := s.read("PUT", "/a", sample("a"))
	b := s.read("PUT", "/b", sample("b"))
	rules["publish.schedule"] = 0
	s.call("POST", "/a/submit", articles.Decision{Revision: 1}, 403)
	rules["publish.schedule"] = 1
	a = s.decide(a, "submit", "")
	s.call("POST", "/b/submit", articles.Decision{Revision: 1}, 403)
	rules["publish.manual"] = 0
	s.call("POST", "/a/approve", articles.Decision{Revision: 2, By: "Ann"}, 403)
	rules["publish.manual"] = 1
	codes := make(chan int, 2)
	for range 2 {
		go func() {
			req := httptest.NewRequest("POST", "/api/articles/a/approve", strings.NewReader(`{"revision":2,"by":"Ann"}`))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()
			s.mux.ServeHTTP(rec, req)
			codes <- rec.Code
		}()
	}
	got := []int{<-codes, <-codes}
	slices.Sort(got)
	if !slices.Equal(got, []int{200, 409}) {
		t.Fatal(got)
	}
	a = s.read("GET", "/a", nil)
	s.call("GET", "/a/wordpress?revision=3", nil, 200)
	rules["network.wordpress"] = 0
	s.call("GET", "/a/wordpress?revision=3", nil, 403)
	s.decide(a, "cancel", "")
	s.call("POST", "/b/submit", articles.Decision{Revision: 1}, 403)
	rules["network.wordpress"] = 1
	s.decide(b, "submit", "")
}

func TestPreviewPayloads(t *testing.T) {
	a := sample("wp")
	a.Status, a.By = "queued", "Editor"
	req, err := requestPreview(a, "wordpress", start)
	if err != nil || req.Method != "POST" || req.URL != "https://press.example.org/atelier/wp-json/wp/v2/posts" ||
		req.Body["status"] != "future" || req.Body["date_gmt"] != "2030-11-03T06:30:00" || req.Body["slug"] != a.Slug || req.Body["excerpt"] != "A &lt;short&gt; summary" {
		t.Fatalf("%+v, %v", req, err)
	}
	const want = `<h2>Lomé &amp; Accra</h2>
<p>Meet <strong>Sam</strong> and <em>Alex</em>.<br><a href="https://press.example.org/r?one=1&amp;two=2">RSVP</a></p>
<h3>Today</h3>
<blockquote><p>&lt;Time&gt;</p></blockquote>
<ul><li>A</li><li>B</li></ul>
<figure><img src="https://press.example.org/pic.png" alt="A &amp; B"><figcaption>Photo courtesy of Pierre</figcaption></figure>
<p><a href="https://press.example.org/join">Join</a></p>`
	if req.Body["content"] != want {
		t.Fatal(req.Body["content"])
	}
	a.CMS = "ghost"
	a.Slug = ""
	ghost, err := requestPreview(a, "ghost", start)
	if err != nil || ghost.URL != "https://press.example.org/atelier/ghost/api/admin/posts/?source=html" {
		t.Fatal(ghost, err)
	}
	posts := ghost.Body["posts"].([]map[string]any)
	if len(posts) != 1 || posts[0]["html"] != want || posts[0]["published_at"] != "2030-11-03T06:30:00.000Z" || posts[0]["status"] != "scheduled" || posts[0]["custom_excerpt"] != a.Excerpt || posts[0]["slug"] != nil {
		t.Fatal(posts)
	}
	a.CMS = "manual"
	if _, err := requestPreview(a, "manual", start); err == nil {
		t.Fatal("manual has no API preview")
	}
	a.CMS = "wordpress"
	a.Blocks[1].Text = "Literal <strong> [gallery] [click](http://example.org)"
	literal, err := requestPreview(a, "wordpress", start)
	if err != nil || !strings.Contains(literal.Body["content"].(string), "Literal &lt;strong&gt; &#91;gallery&#93; &#91;click&#93;(http://example.org)") {
		t.Fatal(literal, err)
	}
}

func TestPartialDraftAndValidation(t *testing.T) {
	now := start
	s := setup(t, ":memory:", &now, nil)
	s.call("PUT", "/due", sample("due"), 400)
	s.call("PUT", "/a", sample("b"), 400)
	s.call("PUT", "/a", map[string]any{"id": "a", "unknown": true}, 400)
	a := articles.Article{Summary: articles.Summary{ID: "a", CMS: "manual"}, Blocks: []articles.Block{}}
	a = s.read("PUT", "/a", a)
	s.call("POST", "/a/submit", articles.Decision{Revision: a.Revision}, 400)
	for _, mutate := range []func(*articles.Article){
		func(a *articles.Article) { a.Site = "http://example.org/" },
		func(a *articles.Article) { a.Site = "https://localhost" },
		func(a *articles.Article) { a.Site = "https://user@site.example.org" },
		func(a *articles.Article) { a.Site = "https://site.example.org/post?x=1" },
		func(a *articles.Article) { a.Site = "https://127.0.0.1" },
		func(a *articles.Article) { a.Site = "https://127.1" },
		func(a *articles.Article) { a.Site = "https://blog.localhost" },
		func(a *articles.Article) { a.Site = "https://media.local" },
		func(a *articles.Article) { a.Site = "https://press.example.org/../" },
		func(a *articles.Article) { a.Site = "https://press.example.org:99999" },
		func(a *articles.Article) { a.Blocks[1].Text = " " },
		func(a *articles.Article) { a.Blocks[5].URL = "file:///picture.jpg" },
		func(a *articles.Article) { a.Blocks[5].Alt = " " },
		func(a *articles.Article) { a.Blocks[6].URL = "https://localhost/go" },
		func(a *articles.Article) { a.Blocks[4].ID = "a" },
		func(a *articles.Article) { a.Slug = "bad/slug" },
		func(a *articles.Article) { a.Zone = "Local" },
		func(a *articles.Article) { a.Zone = "Bad/Zone" },
		func(a *articles.Article) { a.ScheduledAt = "not-a-date" },
		func(a *articles.Article) { a.ScheduledAt = "" },
		func(a *articles.Article) { a.Excerpt = strings.Repeat("a", 1001) },
		func(a *articles.Article) { a.Blocks[0].Text = strings.Repeat("a", 16001) },
		func(a *articles.Article) { a.Blocks[2].Kind = "raw" },
	} {
		doc := sample("a")
		mutate(&doc)
		if doc.ValidateSubmission() == nil {
			t.Fatal("accepted invalid input", doc.Summary)
		}
	}
	old := sample("old")
	old.ScheduledAt = now.Add(-16 * time.Minute).Format(time.RFC3339)
	s.read("PUT", "/old", old)
	s.call("POST", "/old/submit", articles.Decision{Revision: 1}, 400)
}

func TestNoPreviewForUnapprovedOrMismatchedGhost(t *testing.T) {
	now := start
	s := setup(t, ":memory:", &now, nil)
	a := sample("post")
	a.CMS = "ghost"
	a = s.read("PUT", "/post", a)
	a = s.decide(a, "submit", "")
	s.call("GET", "/post/ghost?revision=2", nil, 409)
	a = s.decide(a, "approve", "Clara")
	s.call("GET", "/post/wordpress?revision=3", nil, 409)
	raw := s.call("GET", "/post/ghost?revision=3", nil, 200)
	if !bytes.Contains(raw, []byte("/ghost/api/admin/posts/?source=html")) || !bytes.Contains(raw, []byte(`"status":"scheduled"`)) {
		t.Fatal("missing Ghost preview")
	}
	// Changing even a block's position cancels the previous approval.
	a.Blocks[0], a.Blocks[1] = a.Blocks[1], a.Blocks[0]
	changed := s.read("PUT", "/post", a)
	if changed.Status != "draft" || changed.By != "" {
		t.Fatal(changed.Summary)
	}
	s.call("GET", "/post/ghost?revision=3", nil, 409)
	s.call("GET", "/post/ghost?revision=4", nil, 409)
}

func TestDueBadgeNeverRoundsToAnEarlierInstant(t *testing.T) {
	now := start
	s := setup(t, ":memory:", &now, nil)
	a := sample("now")
	a.ScheduledAt = now.Add(time.Microsecond).Format(time.RFC3339Nano)
	a = s.read("PUT", "/now", a)
	a = s.decide(a, "submit", "")
	a = s.decide(a, "approve", "Clara")
	s.due(0)
	s.call("POST", "/now/confirm", articles.Decision{Revision: a.Revision}, 400)
	now = now.Add(time.Millisecond)
	s.due(1)
	s.decide(a, "confirm", "")
	s.due(0)
}

func TestDocumentKindsAndLanguages(t *testing.T) {
	now := start
	path := filepath.Join(t.TempDir(), "documents.db")
	s := setup(t, path, &now, nil)
	// Old clients can still send articles without kind and locale.
	legacy := s.read("PUT", "/legacy", sample("legacy"))
	legacy.Kind, legacy.Locale = "article", "en"
	legacy = s.read("PUT", "/legacy", legacy)

	book := articles.Article{
		Summary: articles.Summary{
			ID: "livre", Kind: "book", Locale: "fr", Title: "L’atelier de Lomé",
			CMS: "manual", Zone: "Africa/Lome",
		},
		Blocks: []articles.Block{
			{ID: "ch1", Kind: "h2", Text: "Première partie"},
			{ID: "p1", Kind: "paragraph", Text: "Le tour et l’argile"},
			{ID: "page", Kind: "pagebreak"},
			{ID: "ch2", Kind: "h2", Text: "Deuxième partie"},
			{ID: "p2", Kind: "paragraph", Text: "Le feu"},
		},
	}
	book = s.read("PUT", "/livre", book)
	s.db.Close()
	s = setup(t, path, &now, nil)
	if got := s.read("GET", "/livre", nil); !reflect.DeepEqual(got, book) {
		t.Fatal("book changed after restart", got)
	}
	var rows []articles.Summary
	if json.Unmarshal(s.call("GET", "", nil, 200), &rows) != nil || len(rows) != 2 ||
		!slices.Contains(rows, book.Summary) || !slices.Contains(rows, legacy.Summary) {
		t.Fatalf("wrong document summaries: %+v", rows)
	}
	for _, patch := range []func(*articles.Article){
		func(a *articles.Article) { a.Kind = "unknown" },
		func(a *articles.Article) { a.Locale = "arbitrary" },
		func(a *articles.Article) { a.CMS = "ghost" },
		func(a *articles.Article) { a.ScheduledAt = now.Format(time.RFC3339) },
		func(a *articles.Article) { a.Site = "https://press.example.org" },
		func(a *articles.Article) { a.Slug = "livre" },
	} {
		bad := book
		patch(&bad)
		s.call("PUT", "/livre", bad, 400)
	}
	s.call("POST", "/livre/submit", articles.Decision{Revision: book.Revision}, 400)
	s.call("GET", "/livre/wordpress?revision=1", nil, 409)
	s.call("GET", "/livre/ghost?revision=1", nil, 409)
	s.due(0)

	// A legacy tab must not silently turn a book into a schedulable article.
	book.Kind = ""
	s.call("PUT", "/livre", book, 409)
	book.Kind, book.Locale = "book", "en"
	updated := s.read("PUT", "/livre", book)
	if updated.Status != "draft" || updated.Revision != 2 || updated.Locale != "en" {
		t.Fatal(updated.Summary)
	}
	s.call("DELETE", "/livre?revision=2", nil, 200)
	s.call("GET", "/livre", nil, 404)
}

func TestPrivateEditorialMetadataPersistsWithoutListOrPublicationLeak(t *testing.T) {
	now := start
	s := setup(t, filepath.Join(t.TempDir(), "editorial.db"), &now, nil)
	a := sample("editorial")
	a.Editorial = &articles.EditorialDetails{Author: "Amara Koffi", Category: "Architecture", Date: "2026-05-17", Tags: []string{"Courtyard", "Schools"}, Notes: "Private editorial note", Comments: []articles.EditorialComment{{ID: "review-1", BlockID: a.Blocks[0].ID, Revision: 0, Created: 1770000000000, Anchor: "First passage", Text: "Private anchored comment", State: "open"}}, SocialCaptions: map[string]string{"linkedin": "Private network caption", "instagram": "", "threads": "Légende privée"}}
	saved := s.read("PUT", "/editorial", a)
	got := s.read("GET", "/editorial", nil)
	if !reflect.DeepEqual(got.Editorial, a.Editorial) || saved.Revision != got.Revision {
		t.Fatal("editorial metadata not persisted", got.Editorial)
	}
	raw := s.call("GET", "", nil, 200)
	if bytes.Contains(raw, []byte("Private anchored comment")) || bytes.Contains(raw, []byte("Private editorial note")) || bytes.Contains(raw, []byte("editorial\":{")) || bytes.Contains(raw, []byte("Private network caption")) || bytes.Contains(raw, []byte("socialCaptions")) {
		t.Fatal("private metadata in summary list")
	}
	approved := s.decide(s.decide(saved, "submit", ""), "approve", "Reviewer")
	preview := s.call("GET", "/editorial/wordpress?revision=3", nil, 200)
	if approved.Editorial == nil || bytes.Contains(preview, []byte("Private anchored comment")) || bytes.Contains(preview, []byte("Private editorial note")) || bytes.Contains(preview, []byte("Amara Koffi")) || bytes.Contains(preview, []byte("Private network caption")) || bytes.Contains(preview, []byte("Légende privée")) || bytes.Contains(preview, []byte("socialCaptions")) {
		t.Fatal("metadata missing or automatically published")
	}
	bad := sample("bad-editorial")
	bad.Editorial = &articles.EditorialDetails{Date: "2026-02-30"}
	s.call("PUT", "/bad-editorial", bad, 400)
	bad.Editorial = &articles.EditorialDetails{Comments: []articles.EditorialComment{{ID: "invalid", BlockID: "block", Revision: 0, Created: 1, Text: " ", State: "open"}}}
	s.call("PUT", "/bad-editorial", bad, 400)
}

func TestPrivateNetworkCaptionDraftValidationAndReset(t *testing.T) {
	now := start
	s := setup(t, filepath.Join(t.TempDir(), "caption.db"), &now, nil)
	a := sample("caption")
	a.Editorial = &articles.EditorialDetails{Notes: "Keep other editorial details", SocialCaptions: map[string]string{
		"linkedin": strings.Repeat("é", 4000), "instagram": "", "mastodon": "Line one\nLine two",
	}}
	saved := s.read("PUT", "/caption", a)
	got := s.read("GET", "/caption", nil)
	if !reflect.DeepEqual(a.Editorial, got.Editorial) || got.Excerpt != a.Excerpt || got.Revision != saved.Revision {
		t.Fatal("private caption draft failed to persist independently", got.Editorial)
	}
	delete(got.Editorial.SocialCaptions, "instagram")
	delete(got.Editorial.SocialCaptions, "linkedin")
	got = s.read("PUT", "/caption", got)
	if len(got.Editorial.SocialCaptions) != 1 || got.Editorial.Notes != a.Editorial.Notes || got.Excerpt != a.Excerpt {
		t.Fatal("reset changed unrelated data", got.Editorial)
	}
	got.Editorial.SocialCaptions = nil
	got = s.read("PUT", "/caption", got)
	if got.Editorial.SocialCaptions != nil || got.Editorial.Notes != a.Editorial.Notes {
		t.Fatal("last caption reset must omit only the private map", got.Editorial)
	}
	for _, captions := range []map[string]string{
		{}, {"linkedin": strings.Repeat("é", 4001)}, {"LinkedIn": "Case mismatch"},
		{"unsupported": "Unknown network"}, {"linkedin": "invalid\x01control"},
	} {
		bad := sample("bad-caption")
		bad.Editorial = &articles.EditorialDetails{SocialCaptions: captions}
		// The empty map is omitted by the typed transport (omitempty); use
		// invalid nonempty maps to exercise the real HTTP admission boundary.
		if len(captions) == 0 {
			if bad.ValidateDraft() == nil {
				t.Fatal("empty explicit map must be omitted")
			}
			continue
		}
		s.call("PUT", "/bad-caption", bad, 400)
	}
}
