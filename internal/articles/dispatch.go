package articles

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
)

// This interface only has an in-memory implementation in dispatch_test.go.
// No HTTP client, fallback sender, route, timer or credential is registered.
// The scope belongs to the transport envelope, never the CMS JSON body.
type cmsFixture interface {
	offlineCMS()
	authorised(context.Context, dispatchScope) bool
	exchange(context.Context, dispatchScope, request) (int, []byte, error)
}

type dispatchScope struct {
	Account, CMS, Site, Article string
	Revision                    int64
	Snapshot                    [32]byte
}

// Bind the separate site grant to the exact locally approved document,
// including order, approver, revisions, schedule and destination.
func dispatchFor(a article, account string) dispatchScope {
	body, _ := json.Marshal(a)
	return dispatchScope{account, a.CMS, a.Site, a.ID, a.Revision, sha256.Sum256(body)}
}

var errHeld = errors.New("check the existing CMS scheduling attempt before proceeding")

// Retire the whole local article ID after the first attempt. A new revision
// must never silently bypass a lost reply. This table is created exclusively
// on explicit use of the rehearsal in a disposable workspace.
const dispatchSchema = `CREATE TABLE IF NOT EXISTS article_attempts (
 article TEXT PRIMARY KEY, revision INTEGER NOT NULL, snapshot BLOB NOT NULL,
 account TEXT NOT NULL, cms TEXT NOT NULL, site TEXT NOT NULL, site_key TEXT NOT NULL,
 provider_id TEXT, state TEXT NOT NULL CHECK(state IN ('held','scheduled')),
 UNIQUE(cms,site_key,provider_id)
)`

type dispatch struct {
	db      *sql.DB
	now     func() time.Time
	fixture cmsFixture
}

func (d dispatch) review(ctx context.Context, grant dispatchScope) (request, error) {
	if d.fixture == nil || d.db == nil || d.now == nil || !validID.MatchString(grant.Account) ||
		!d.fixture.authorised(ctx, grant) {
		return request{}, access
	}
	a, err := load(ctx, d.db, grant.Article)
	if err != nil {
		return request{}, err
	}
	if grant != dispatchFor(a, grant.Account) {
		return request{}, conflict
	}
	due, err := time.Parse(time.RFC3339, a.ScheduledAt)
	// Keep the approved instant exact, including for a seconds-only API.
	if err != nil || due.Nanosecond() != 0 {
		return request{}, scheduleError
	}
	return a.requestPreview(grant.CMS, d.now())
}

// schedule reserves before handing over the payload. Once there is any
// possibility of an accepted request, a failure leaves a durable hold.
// Manual article state and a verified remote scheduling receipt are distinct.
func (d dispatch) schedule(ctx context.Context, grant dispatchScope) (string, error) {
	if _, err := d.review(ctx, grant); err != nil {
		return "", err
	}
	if _, err := d.db.ExecContext(ctx, dispatchSchema); err != nil {
		return "", err
	}
	site, ok := address(grant.Site, true)
	if !ok {
		return "", access
	}
	siteKey := strings.ToLower(strings.TrimSuffix(site.Host, ":443")) + strings.TrimRight(site.Path, "/")
	result, err := d.db.ExecContext(ctx, `INSERT INTO article_attempts
 (article,revision,snapshot,account,cms,site,site_key,state)
 SELECT id,revision,?,?,?,?,?,'held' FROM articles WHERE id=? AND revision=? AND status='queued'
 ON CONFLICT(article) DO NOTHING`, grant.Snapshot[:], grant.Account, grant.CMS, grant.Site, siteKey, grant.Article, grant.Revision)
	if err != nil {
		return "", err
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return "", errHeld
	}
	create, err := d.review(ctx, grant)
	if err != nil {
		return "", errHeld
	}
	code, raw, err := d.fixture.exchange(ctx, grant, create)
	if err != nil || code != 201 {
		return "", errHeld
	}
	// Reconstruct the canonical request from storage. The transport received a
	// mutable map and cannot dictate the content against which we check it.
	approved, err := d.review(ctx, grant)
	if err != nil {
		return "", errHeld
	}
	id := providerReceipt(grant, approved, raw)
	if id == "" {
		return "", errHeld
	}
	// Keep the candidate ID for manual reconciliation even if read-back fails.
	result, err = d.db.ExecContext(ctx, `UPDATE article_attempts SET provider_id=?
 WHERE article=? AND snapshot=? AND provider_id IS NULL`, id, grant.Article, grant.Snapshot[:])
	if err != nil {
		return "", errHeld
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return "", errHeld
	}
	path := strings.TrimRight(grant.Site, "/") + "/wp-json/wp/v2/posts/" + id + "?context=edit"
	if grant.CMS == "ghost" {
		path = strings.TrimRight(grant.Site, "/") + "/ghost/api/admin/posts/" + id + "/?formats=html"
	}
	code, raw, err = d.fixture.exchange(ctx, grant, request{Method: "GET", URL: path})
	if err != nil || code != 200 || providerReceipt(grant, approved, raw) != id {
		return "", errHeld
	}
	if _, err = d.review(ctx, grant); err != nil {
		return "", errHeld
	}
	result, err = d.db.ExecContext(ctx, `UPDATE article_attempts SET state='scheduled'
 WHERE article=? AND snapshot=? AND provider_id=? AND state='held'
 AND EXISTS (SELECT 1 FROM articles WHERE id=article_attempts.article
 AND revision=article_attempts.revision AND status='queued')`, grant.Article, grant.Snapshot[:], id)
	if err != nil {
		return "", errHeld
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return "", errHeld
	}
	return id, nil
}

var ghostID = regexp.MustCompile("^[a-f0-9]{24}$")

// Require provider-native fields, never a made-up echoed revision number.
// Exact content comparison deliberately holds lossy CMS conversions for review.
func providerReceipt(grant dispatchScope, approved request, data []byte) string {
	if len(data) == 0 || len(data) > 8<<20 {
		return ""
	}
	var id, link string
	switch grant.CMS {
	case "wordpress":
		var p struct {
			ID                      int64
			Link, Status, Slug      string
			Date                    string `json:"date_gmt"`
			Title, Content, Excerpt struct{ Raw *string }
		}
		if json.Unmarshal(data, &p) != nil || p.ID <= 0 || p.Status != "future" || p.Date != approved.Body["date_gmt"] ||
			p.Title.Raw == nil || *p.Title.Raw != approved.Body["title"] || p.Content.Raw == nil || *p.Content.Raw != approved.Body["content"] ||
			p.Excerpt.Raw == nil || *p.Excerpt.Raw != approved.Body["excerpt"] ||
			approved.Body["slug"] != nil && p.Slug != approved.Body["slug"] {
			return ""
		}
		id, link = fmt.Sprint(p.ID), p.Link
	case "ghost":
		var response struct {
			Posts []struct {
				ID, URL, Status, Title, HTML, Slug string
				Date                               string `json:"published_at"`
				Excerpt                            string `json:"custom_excerpt"`
				Feature                            string `json:"feature_image"`
				FeatureAlt                         string `json:"feature_image_alt"`
			}
		}
		if json.Unmarshal(data, &response) != nil || len(response.Posts) != 1 {
			return ""
		}
		p := response.Posts[0]
		fields := approved.Body["posts"].([]map[string]any)[0]
		if !ghostID.MatchString(p.ID) || p.Status != "scheduled" || p.Date != fields["published_at"] || p.Title != fields["title"] || p.HTML != fields["html"] ||
			fields["slug"] != nil && p.Slug != fields["slug"] ||
			p.Excerpt != fieldText(fields, "custom_excerpt") ||
			p.Feature != fieldText(fields, "feature_image") ||
			p.FeatureAlt != fieldText(fields, "feature_image_alt") {
			return ""
		}
		id, link = p.ID, p.URL
	default:
		return ""
	}
	root, ok := address(grant.Site, true)
	target, valid := address(link, false)
	if !ok || !valid || !strings.EqualFold(root.Host, target.Host) ||
		!strings.HasPrefix(target.Path, strings.TrimRight(root.Path, "/")+"/") {
		return ""
	}
	for _, part := range strings.Split(target.Path, "/") {
		if part == "." || part == ".." || strings.Contains(part, "\\") {
			return ""
		}
	}
	return id
}

func fieldText(fields map[string]any, key string) string {
	value, _ := fields[key].(string)
	return value
}
