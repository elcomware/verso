package publishing

import (
	"bytes"
	"context"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"regexp"
	"strings"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

var (
	facebookID   = regexp.MustCompile("^[1-9][0-9]{0,29}$")
	graphVersion = regexp.MustCompile("^v[1-9][0-9]{0,2}[.]0$")
)

type facebookPage struct {
	endpoint
	pageID string
}

func facebookConfig(client *http.Client, env func(string) string) (facebookPage, bool) {
	id := env("FACEBOOK_PAGE_ID")
	token := env("FACEBOOK_PAGE_TOKEN")
	version := env("FACEBOOK_VERSION")
	if version == "" {
		version = "v27.0"
	}
	if token == "" || !facebookID.MatchString(id) || !graphVersion.MatchString(version) {
		return facebookPage{}, false
	}
	return facebookPage{endpoint{"https://graph.facebook.com/" + version, "Page " + id, token, client}, id}, true
}

func (p facebookPage) Publish(ctx context.Context, s core.Snapshot, kind string, data []byte) core.Outcome {
	if !s.Auto || s.Channel != "facebook" || s.Account != p.account {
		return failure("Facebook account check", providerStatus{}, false)
	}
	// A Page token resolves /me to its own Page. Require a matching ID and
	// Page-specific field before disclosing any user media to the service.
	var page struct{ ID, Category string }
	response, ok := p.call(ctx, http.MethodGet, "/me?fields=id,category", "", p.secret, "", nil, &page)
	if !ok || page.ID != p.pageID || strings.TrimSpace(page.Category) == "" {
		return failure("Facebook Page verification", response, false)
	}
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	ext := ".png"
	if kind == "image/jpeg" {
		ext = ".jpg"
	}
	file, err := form.CreatePart(textproto.MIMEHeader{
		"Content-Disposition": {`form-data; name="source"; filename="post` + ext + `"`},
		"Content-Type":        {kind},
	})
	if err != nil {
		return failure("Facebook photo preparation", providerStatus{}, false)
	}
	if _, err = file.Write(data); err != nil || form.WriteField("caption", s.Caption) != nil ||
		(s.Alt != "" && form.WriteField("alt_text_custom", s.Alt) != nil) ||
		form.WriteField("published", "true") != nil || form.Close() != nil {
		return failure("Facebook photo preparation", providerStatus{}, false)
	}
	var result struct {
		ID     string `json:"id"`
		PostID string `json:"post_id"`
	}
	// The single multipart write is also the public action. Never retry an
	// ambiguous result or interpret an upload ID as a feed-post receipt.
	if s.RecordAttempt != nil && s.RecordAttempt(ctx, p.pageID, "") != nil {
		return failure("Saving delivery details", providerStatus{}, false)
	}
	response, ok = p.call(ctx, http.MethodPost, "/"+p.pageID+"/photos", form.FormDataContentType(), p.secret, "", body.Bytes(), &result)
	suffix, match := strings.CutPrefix(result.PostID, p.pageID+"_")
	if !ok || !facebookID.MatchString(result.ID) || !match || !facebookID.MatchString(suffix) {
		return failure("Facebook Page post", response, true)
	}
	return core.Outcome{Status: core.Published, Receipt: result.PostID}
}
