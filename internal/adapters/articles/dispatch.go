package articles

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/domain/articles"
	"github.com/elcomware/verso/internal/ports/editorial"
)

// This interface only has an in-memory implementation in dispatch_test.go.
// No HTTP client, fallback sender, route, timer or credential is registered.
// The scope belongs to the transport envelope, never the CMS JSON body.
type cmsFixture interface {
	offlineCMS()
	authorised(context.Context, dispatchScope) bool
	exchange(context.Context, dispatchScope, request) (int, []byte, error)
}

type dispatchScope = editorial.Attempt

// Bind the separate site grant to the exact locally approved document,
// including order, approver, revisions, schedule and destination.
func dispatchFor(a articles.Article, account string) dispatchScope {
	body, _ := json.Marshal(a)
	return dispatchScope{Account: account, CMS: a.CMS, Site: a.Site, Article: a.ID, Revision: a.Revision, Snapshot: sha256.Sum256(body)}
}

var errHeld = editorial.ErrHeld

type dispatch struct {
	store   editorial.Attempts
	now     func() time.Time
	fixture cmsFixture
}

func (d dispatch) review(ctx context.Context, grant dispatchScope) (request, error) {
	if d.fixture == nil || d.store == nil || d.now == nil || !articles.ValidID(grant.Account) ||
		!d.fixture.authorised(ctx, grant) {
		return request{}, access
	}
	a, err := d.store.Load(ctx, grant.Article)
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
	return requestPreview(a, grant.CMS, d.now())
}

// schedule reserves before handing over the payload. Once there is any
// possibility of an accepted request, a failure leaves a durable hold.
// Manual article state and a verified remote scheduling receipt are distinct.
func (d dispatch) schedule(ctx context.Context, grant dispatchScope) (string, error) {
	if _, err := d.review(ctx, grant); err != nil {
		return "", err
	}
	site, ok := articles.ParseSite(grant.Site)
	if !ok {
		return "", access
	}
	siteKey := strings.ToLower(strings.TrimSuffix(site.Host, ":443")) + strings.TrimRight(site.Path, "/")
	if err := d.store.Reserve(ctx, grant, siteKey); err != nil {
		return "", err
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
	if err = d.store.RecordReceipt(ctx, grant, id); err != nil {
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
	if err = d.store.Confirm(ctx, grant, id); err != nil {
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
	root, ok := articles.ParseSite(grant.Site)
	target, valid := articles.ParseLink(link)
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
