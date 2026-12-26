package publishing

import (
	"context"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

// A supplied ID is only a lookup hint. Check the returned owner, publication
// window and service-specific media evidence. Missing reads (including 404),
// write-only credentials and partial responses all leave the job on hold.
func evidence(status providerStatus, receipt string, matched bool) core.Outcome {
	if matched && status.code == http.StatusOK {
		return core.Outcome{Status: core.Published, Receipt: receipt}
	}
	return core.Outcome{Status: core.Unknown, Cooldown: status.limit}
}

func withinAttempt(started, created time.Time) bool {
	// Allow for provider clock skew and the worker's 55-second send window.
	return !started.IsZero() && !created.IsZero() && created.Sub(started).Abs() <= 2*time.Minute
}

var statusID = regexp.MustCompile("^[0-9]{1,40}$")

func (p mastodon) Verify(ctx context.Context, r core.Review, receipt string) core.Outcome {
	if !statusID.MatchString(receipt) || r.Author == "" || r.Media == "" {
		return core.Outcome{Status: core.Unknown}
	}
	var result struct {
		ID, Visibility string
		Account        struct{ Acct string }
		Created        time.Time             `json:"created_at"`
		Attachments    []struct{ ID string } `json:"media_attachments"`
	}
	// This adapter publishes public statuses. No extra read scope is needed.
	status, ok := p.call(ctx, http.MethodGet, "/api/v1/statuses/"+receipt, "", "", "", nil, &result)
	return evidence(status, receipt, ok && result.ID == receipt && result.Visibility == "public" &&
		strings.EqualFold(result.Account.Acct, r.Author) && withinAttempt(r.At, result.Created) &&
		len(result.Attachments) == 1 && result.Attachments[0].ID == r.Media)
}

var recordKey = regexp.MustCompile("^[a-zA-Z0-9_~:-]{1,128}$")

func (p bluesky) Verify(ctx context.Context, r core.Review, receipt string) core.Outcome {
	const collection = "app.bsky.feed.post"
	key, found := strings.CutPrefix(receipt, "at://"+r.Author+"/"+collection+"/")
	if !found || !recordKey.MatchString(key) || !strings.HasPrefix(r.Author, "did:") || r.Media == "" {
		return core.Outcome{Status: core.Unknown}
	}
	var result struct {
		URI   string
		Value struct {
			Text      string
			CreatedAt time.Time
			Embed     struct {
				Images []struct {
					Alt   string
					Image struct {
						Ref struct {
							Link string `json:"$link"`
						}
					}
				}
			}
		}
	}
	query := url.Values{"repo": {r.Author}, "collection": {collection}, "rkey": {key}}
	status, ok := p.call(ctx, http.MethodGet, "/xrpc/com.atproto.repo.getRecord?"+query.Encode(), "", "", "", nil, &result)
	images := result.Value.Embed.Images
	return evidence(status, receipt, ok && result.URI == receipt && result.Value.Text == r.Caption &&
		withinAttempt(r.At, result.Value.CreatedAt) && len(images) == 1 && images[0].Alt == r.Alt && images[0].Image.Ref.Link == r.Media)
}

func (p linkedin) Verify(ctx context.Context, r core.Review, receipt string) core.Outcome {
	if !postURN.MatchString(receipt) || r.Author != p.author || !imageURN.MatchString(r.Media) {
		return core.Outcome{Status: core.Unknown}
	}
	var result struct {
		ID, Author, LifecycleState string
		CreatedAt                  int64
		Content                    struct{ Media struct{ ID string } }
	}
	status, _ := p.request(ctx, http.MethodGet, linkedinAPI+"posts/"+url.QueryEscape(receipt), "", nil, &result)
	return evidence(status, receipt, result.ID == receipt && result.Author == r.Author && result.LifecycleState == "PUBLISHED" &&
		withinAttempt(r.At, time.UnixMilli(result.CreatedAt)) && result.Content.Media.ID == r.Media)
}

func (p facebookPage) Verify(ctx context.Context, r core.Review, receipt string) core.Outcome {
	suffix, found := strings.CutPrefix(receipt, p.pageID+"_")
	if !found || !facebookID.MatchString(suffix) || p.pageID != r.Author {
		return core.Outcome{Status: core.Unknown}
	}
	var result struct {
		ID          string
		Message     *string
		From        struct{ ID string }
		Created     string `json:"created_time"`
		Published   bool   `json:"is_published"`
		Attachments struct {
			Data []struct {
				MediaType string `json:"media_type"`
			}
		}
	}
	// A Page photo is created and published in one request, so there is
	// no pre-upload ID. Require a non-empty matching caption and the
	// operator's independent visual review in addition to the Page data.
	if strings.TrimSpace(r.Caption) == "" {
		return core.Outcome{Status: core.Unknown}
	}
	query := url.Values{"fields": {"id,from,message,created_time,is_published,attachments{media_type}"}}
	status, ok := p.call(ctx, http.MethodGet, "/"+receipt+"?"+query.Encode(), "", p.secret, "", nil, &result)
	created, err := time.Parse("2006-01-02T15:04:05-0700", result.Created)
	if err != nil {
		created, _ = time.Parse(time.RFC3339, result.Created)
	}
	data := result.Attachments.Data
	return evidence(status, receipt, ok && result.ID == receipt && result.Published && result.From.ID == p.pageID &&
		withinAttempt(r.At, created) && result.Message != nil && *result.Message == r.Caption &&
		len(data) == 1 && data[0].MediaType == "photo")
}
