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
	"strconv"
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

func configured() map[string]core.Publisher { return configuredWith("STUDIO_") }

// Optional profiles use distinct operator-provisioned environment namespaces.
// Never mix partial values from different accounts or derive a key from a
// request. Each account still needs its own time-limited approved host grant.
func additional() map[string][]core.Publisher {
	out := map[string][]core.Publisher{}
	ids := strings.Split(os.Getenv("STUDIO_PUBLISH_PROFILE_IDS"), ",")
	if len(ids) > 32 {
		return nil
	}
	valid := regexp.MustCompile("^[A-Z][A-Z0-9_]{0,30}$")
	for _, id := range ids {
		if !valid.MatchString(id) {
			continue
		}
		for net, p := range configuredWith("STUDIO_PROFILE_" + id + "_") {
			out[net] = append(out[net], p)
		}
	}
	return out
}

func configuredWith(prefix string) map[string]core.Publisher {
	out := map[string]core.Publisher{}
	// No redirect may forward a token, login request, or approved image.
	client := &http.Client{Timeout: 25 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	env := func(key string) string { return strings.TrimSpace(os.Getenv(prefix + key)) }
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
func (p endpoint) call(ctx context.Context, method, path, kind, token, key string, body []byte, dst any) (providerStatus, bool) {
	req, err := http.NewRequestWithContext(ctx, method, p.base+path, bytes.NewReader(body))
	if err != nil {
		return providerStatus{}, false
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
		return providerStatus{}, false
	}
	defer res.Body.Close()
	code := res.StatusCode
	if code < 200 || code >= 300 {
		return statusOf(res), false
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	return statusOf(res), err == nil && json.Unmarshal(data, dst) == nil
}

type providerStatus struct {
	code  int
	limit *core.Cooldown
}

// Only keep parsed scheduling information. Provider response text and
// arbitrary headers must never reach the queue or its error messages.
func statusOf(r *http.Response) providerStatus {
	status := providerStatus{code: r.StatusCode}
	value := strings.TrimSpace(r.Header.Get("Retry-After"))
	if r.StatusCode == http.StatusTooManyRequests || (r.StatusCode == http.StatusServiceUnavailable && value != "") {
		status.limit = &core.Cooldown{}
		if seconds, err := strconv.ParseUint(value, 10, 32); err == nil {
			status.limit.Delay = time.Duration(seconds) * time.Second
		} else if when, err := http.ParseTime(value); err == nil {
			status.limit.Until = when.UTC()
		}
	}
	return status
}

func failure(step string, response providerStatus, final bool) core.Outcome {
	code := response.code
	if final && (code < 400 || code == 408 || code == 409 || code >= 500) {
		return core.Outcome{Status: core.Unknown, Error: "Delivery not confirmed. Check the provider before posting again.", Cooldown: response.limit}
	}
	msg := step + " failed."
	if code != 0 {
		msg = fmt.Sprintf("%s failed (HTTP %d).", step, code)
	}
	return core.Outcome{Status: core.Failed, Error: msg + " Review the account and post requirements.", Cooldown: response.limit}
}

func (p mastodon) Publish(ctx context.Context, s core.Snapshot, kind string, data []byte) core.Outcome {
	var viewer struct{ ID, Username string }
	response, ok := p.call(ctx, http.MethodGet, "/api/v1/accounts/verify_credentials", "", p.secret, "", nil, &viewer)
	if !ok || (s.Subject != "" && s.Subject != viewer.ID) || !strings.EqualFold("@"+viewer.Username+"@"+strings.TrimPrefix(p.base, "https://"), s.Account) {
		return failure("Account check", response, false)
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
		return failure("Media preparation", providerStatus{}, false)
	}
	if _, err = file.Write(data); err != nil || form.WriteField("description", s.Alt) != nil || form.Close() != nil {
		return failure("Media preparation", providerStatus{}, false)
	}
	var media struct {
		ID  string
		URL string
	}
	response, ok = p.call(ctx, http.MethodPost, "/api/v2/media", form.FormDataContentType(), p.secret, "", body.Bytes(), &media)
	if !ok || !username.MatchString(media.ID) {
		return failure("Image upload", response, false)
	}
	id := media.ID
	for response.code == 202 || response.code == 206 || media.URL == "" {
		select {
		case <-ctx.Done():
			return failure("Media processing", providerStatus{}, false)
		case <-time.After(time.Second):
		}
		response, ok = p.call(ctx, http.MethodGet, "/api/v1/media/"+id, "", p.secret, "", nil, &media)
		if !ok || media.ID != id {
			return failure("Media processing", response, false)
		}
	}
	values := url.Values{"status": {s.Caption}, "media_ids[]": {id}, "visibility": {"public"}}
	if s.RecordAttempt != nil && s.RecordAttempt(ctx, viewer.Username, id) != nil {
		return failure("Saving delivery details", providerStatus{}, false)
	}
	var status struct{ ID string }
	response, ok = p.call(ctx, http.MethodPost, "/api/v1/statuses", "application/x-www-form-urlencoded", p.secret, s.ID, []byte(values.Encode()), &status)
	if !ok || !username.MatchString(status.ID) {
		return failure("Post", response, true)
	}
	return core.Outcome{Status: core.Published, Receipt: status.ID}
}

func (p bluesky) Publish(ctx context.Context, s core.Snapshot, kind string, data []byte) core.Outcome {
	const xrpc = "/xrpc/com.atproto."
	login, _ := json.Marshal(map[string]string{"identifier": strings.TrimPrefix(p.account, "@"), "password": p.secret})
	var session struct{ DID, Handle, AccessJWT string }
	response, ok := p.call(ctx, http.MethodPost, xrpc+"server.createSession", "application/json", "", "", login, &session)
	if !ok || (s.Subject != "" && s.Subject != session.DID) || !strings.EqualFold("@"+session.Handle, s.Account) || !strings.HasPrefix(session.DID, "did:") || session.AccessJWT == "" {
		return failure("Account check", response, false)
	}
	var upload struct{ Blob map[string]any }
	response, ok = p.call(ctx, http.MethodPost, xrpc+"repo.uploadBlob", kind, session.AccessJWT, "", data, &upload)
	if !ok || upload.Blob["ref"] == nil {
		return failure("Image upload", response, false)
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
		return failure("Post preparation", providerStatus{}, false)
	}
	ref, _ := upload.Blob["ref"].(map[string]any)
	cid, _ := ref["$link"].(string)
	if s.RecordAttempt != nil && (cid == "" || len(cid) > 256 || len(session.DID) > 512 || s.RecordAttempt(ctx, session.DID, cid) != nil) {
		return failure("Saving delivery details", providerStatus{}, false)
	}
	var post struct{ URI string }
	response, ok = p.call(ctx, http.MethodPost, xrpc+"repo.createRecord", "application/json", session.AccessJWT, "", record, &post)
	prefix := "at://" + session.DID + "/" + collection + "/"
	if !ok || !strings.HasPrefix(post.URI, prefix) || len(post.URI) <= len(prefix) || len(post.URI) > 2048 {
		return failure("Post", response, true)
	}
	return core.Outcome{Status: core.Published, Receipt: post.URI}
}
