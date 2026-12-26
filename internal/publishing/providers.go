package publishing

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

type endpoint struct {
	base, account, secret string
	client                *http.Client
}

func (p endpoint) Account() string { return p.account }

type mastodon struct{ endpoint }
type bluesky struct{ endpoint }

var (
	username = regexp.MustCompile("^[a-zA-Z0-9_]+$")
	handle   = regexp.MustCompile("^[a-z0-9-]+([.][a-z0-9-]+)+$")
)

func configured() map[string]core.Publisher {
	out := map[string]core.Publisher{}
	// No redirect may forward a token, login request, or approved image.
	client := &http.Client{Timeout: 25 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	env := func(key string) string { return strings.TrimSpace(os.Getenv("STUDIO_" + key)) }
	u, err := url.Parse(env("MASTODON_URL"))
	user := strings.TrimPrefix(env("MASTODON_USER"), "@")
	token := env("MASTODON_TOKEN")
	if err == nil && u.Scheme == "https" && u.Hostname() != "" && u.User == nil && u.RawQuery == "" && u.Fragment == "" && (u.Path == "" || u.Path == "/") && username.MatchString(user) && token != "" {
		host := strings.ToLower(u.Host)
		out["mastodon"] = mastodon{endpoint{"https://" + host, "@" + user + "@" + host, token, client}}
	}
	h := strings.ToLower(strings.TrimPrefix(env("BLUESKY_HANDLE"), "@"))
	if password := env("BLUESKY_APP_PASSWORD"); handle.MatchString(h) && password != "" {
		out["bluesky"] = bluesky{endpoint{"https://bsky.social", "@" + h, password, client}}
	}
	if provider, ok := linkedinConfig(client, env); ok {
		out["linkedin"] = provider
	}
	if provider, ok := facebookConfig(client, env); ok {
		out["facebook"] = provider
	}
	return out
}

// call returns only HTTP status and validated JSON. Never pass provider
// diagnostics, credentials, or transport errors through to the app.
func (p endpoint) call(ctx context.Context, method, path, kind, token, key string, body []byte, dst any) (int, bool) {
	req, err := http.NewRequestWithContext(ctx, method, p.base+path, bytes.NewReader(body))
	if err != nil {
		return 0, false
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	if kind != "" {
		req.Header.Set("Content-Type", kind)
	}
	if key != "" {
		req.Header.Set("Idempotency-Key", key)
	}
	res, err := p.client.Do(req)
	if err != nil {
		return 0, false
	}
	defer res.Body.Close()
	code := res.StatusCode
	if code < 200 || code >= 300 {
		return code, false
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	return code, err == nil && json.Unmarshal(data, dst) == nil
}

func failure(step string, code int, final bool) core.Outcome {
	if final && (code < 400 || code == 408 || code >= 500) {
		return core.Outcome{Status: core.Unknown, Error: "Delivery not confirmed. Check the account before rescheduling."}
	}
	msg := step + " failed."
	if code != 0 {
		msg = fmt.Sprintf("%s failed (HTTP %d).", step, code)
	}
	return core.Outcome{Status: core.Failed, Error: msg + " Review the account and post requirements."}
}

func (p mastodon) Publish(ctx context.Context, s core.Snapshot, kind string, data []byte) core.Outcome {
	var viewer struct{ Username string }
	code, ok := p.call(ctx, http.MethodGet, "/api/v1/accounts/verify_credentials", "", p.secret, "", nil, &viewer)
	if !ok || !strings.EqualFold("@"+viewer.Username+"@"+strings.TrimPrefix(p.base, "https://"), s.Account) {
		return failure("Account check", code, false)
	}
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	ext := ".png"
	if kind == "image/jpeg" {
		ext = ".jpg"
	}
	file, err := form.CreatePart(textproto.MIMEHeader{
		"Content-Disposition": {`form-data; name="file"; filename="post` + ext + `"`},
		"Content-Type":        {kind},
	})
	if err != nil {
		return failure("Media preparation", 0, false)
	}
	if _, err = file.Write(data); err != nil || form.WriteField("description", s.Alt) != nil || form.Close() != nil {
		return failure("Media preparation", 0, false)
	}
	var media struct {
		ID  string
		URL string
	}
	code, ok = p.call(ctx, http.MethodPost, "/api/v2/media", form.FormDataContentType(), p.secret, "", body.Bytes(), &media)
	if !ok || !username.MatchString(media.ID) {
		return failure("Image upload", code, false)
	}
	id := media.ID
	for code == 202 || code == 206 || media.URL == "" {
		select {
		case <-ctx.Done():
			return failure("Media processing", 0, false)
		case <-time.After(time.Second):
		}
		code, ok = p.call(ctx, http.MethodGet, "/api/v1/media/"+id, "", p.secret, "", nil, &media)
		if !ok || media.ID != id {
			return failure("Media processing", code, false)
		}
	}
	values := url.Values{"status": {s.Caption}, "media_ids[]": {id}, "visibility": {"public"}}
	var status struct{ ID string }
	code, ok = p.call(ctx, http.MethodPost, "/api/v1/statuses", "application/x-www-form-urlencoded", p.secret, s.ID, []byte(values.Encode()), &status)
	if !ok || !username.MatchString(status.ID) {
		return failure("Post", code, true)
	}
	return core.Outcome{Status: core.Published, Receipt: status.ID}
}

func (p bluesky) Publish(ctx context.Context, s core.Snapshot, kind string, data []byte) core.Outcome {
	const xrpc = "/xrpc/com.atproto."
	login, _ := json.Marshal(map[string]string{"identifier": strings.TrimPrefix(p.account, "@"), "password": p.secret})
	var session struct{ DID, Handle, AccessJWT string }
	code, ok := p.call(ctx, http.MethodPost, xrpc+"server.createSession", "application/json", "", "", login, &session)
	if !ok || !strings.EqualFold("@"+session.Handle, s.Account) || !strings.HasPrefix(session.DID, "did:") || session.AccessJWT == "" {
		return failure("Account check", code, false)
	}
	var upload struct{ Blob map[string]any }
	code, ok = p.call(ctx, http.MethodPost, xrpc+"repo.uploadBlob", kind, session.AccessJWT, "", data, &upload)
	if !ok || upload.Blob["ref"] == nil {
		return failure("Image upload", code, false)
	}
	const collection = "app.bsky.feed.post"
	record, err := json.Marshal(map[string]any{
		"repo": session.DID, "collection": collection,
		"record": map[string]any{
			"$type": collection, "text": s.Caption,
			"createdAt": time.Now().UTC().Format(time.RFC3339Nano),
			"embed": map[string]any{"$type": "app.bsky.embed.images", "images": []map[string]any{
				{"alt": s.Alt, "image": upload.Blob},
			}},
		},
	})
	if err != nil {
		return failure("Post preparation", 0, false)
	}
	var post struct{ URI string }
	code, ok = p.call(ctx, http.MethodPost, xrpc+"repo.createRecord", "application/json", session.AccessJWT, "", record, &post)
	prefix := "at://" + session.DID + "/" + collection + "/"
	if !ok || !strings.HasPrefix(post.URI, prefix) || len(post.URI) <= len(prefix) || len(post.URI) > 2048 {
		return failure("Post", code, true)
	}
	return core.Outcome{Status: core.Published, Receipt: post.URI}
}
