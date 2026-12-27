package publishing

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"path"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

const linkedinAPI = "https://api.linkedin.com/rest/"

var (
	authorURN  = regexp.MustCompile("^urn:li:(organization:[1-9][0-9]{0,30}|person:[A-Za-z0-9_-]{1,128})$")
	imageURN   = regexp.MustCompile("^urn:li:image:[A-Za-z0-9_-]{1,256}$")
	postURN    = regexp.MustCompile("^urn:li:(share|ugcPost):[0-9]{1,40}$")
	apiVersion = regexp.MustCompile("^20[0-9]{2}(0[1-9]|1[0-2])$")
)

type linkedin struct {
	author, token, version string
	client                 *http.Client
}

func linkedinConfig(client *http.Client, env func(string) string) (linkedin, bool) {
	p := linkedin{env("LINKEDIN_AUTHOR"), env("LINKEDIN_TOKEN"), env("LINKEDIN_VERSION"), client}
	if p.version == "" {
		p.version = "202611"
	}
	return p, p.token != "" && authorURN.MatchString(p.author) && apiVersion.MatchString(p.version)
}

func (p linkedin) Account() string { return p.author }

// LinkedIn's little text format reserves punctuation for references and
// templates. Escape it so a caption stays literal and can't tag other accounts.
func commentary(text string) string {
	var b strings.Builder
	for _, r := range text {
		if strings.ContainsRune("|{}@[]()<>#\\*_~", r) {
			b.WriteByte('\\')
		}
		b.WriteRune(r)
	}
	return b.String()
}

// Only the Images API can supply the destination. A token-bearing PUT must
// stay on LinkedIn's documented upload host, even if the response is wrong.
func validUpload(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && u.Scheme == "https" && u.Host == "www.linkedin.com" && u.User == nil && u.Fragment == "" && strings.HasPrefix(u.Path, "/dms-uploads/") && path.Clean(u.Path) == u.Path && !strings.Contains(u.Path, "\\")
}

func (p linkedin) request(ctx context.Context, method, target, kind string, data []byte, dst any) (providerStatus, string) {
	if method == http.MethodPut {
		if !validUpload(target) {
			return providerStatus{}, ""
		}
	} else if !strings.HasPrefix(target, linkedinAPI) {
		return providerStatus{}, ""
	}
	req, err := http.NewRequestWithContext(ctx, method, target, bytes.NewReader(data))
	if err != nil {
		return providerStatus{}, ""
	}
	req.Header.Set("Authorization", "Bearer "+p.token)
	if kind != "" {
		req.Header.Set("Content-Type", kind)
	}
	if method != http.MethodPut {
		req.Header.Set("LinkedIn-Version", p.version)
		req.Header.Set("X-Restli-Protocol-Version", "2.0.0")
	}
	res, err := p.client.Do(req)
	if err != nil {
		return providerStatus{}, ""
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return statusOf(res), ""
	}
	if dst != nil {
		b, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
		if err != nil || json.Unmarshal(b, dst) != nil {
			return providerStatus{}, ""
		}
	}
	return statusOf(res), res.Header.Get("X-RestLi-Id")
}

func (p linkedin) ready(ctx context.Context, urn string) (providerStatus, bool) {
	// w_member_social is write-only. Do not request extra read permissions
	// for members. A post rejected during processing is never auto-retried.
	personal := strings.HasPrefix(p.author, "urn:li:person:")
	for {
		select {
		case <-ctx.Done():
			return providerStatus{}, false
		case <-time.After(2 * time.Second):
		}
		if personal {
			return providerStatus{}, true
		}
		var media struct{ Owner, ID, Status string }
		response, _ := p.request(ctx, http.MethodGet, linkedinAPI+"images/"+url.QueryEscape(urn), "", nil, &media)
		if response.code != 200 || media.Owner != p.author || media.ID != urn {
			return response, false
		}
		switch media.Status {
		case "AVAILABLE":
			return providerStatus{}, true
		case "WAITING_UPLOAD", "PROCESSING":
			continue
		default:
			return providerStatus{}, false
		}
	}
}

func (p linkedin) Publish(ctx context.Context, s core.Snapshot, kind string, data []byte) core.Outcome {
	// A different worker configuration after a restart must never reduce
	// an approved sequence to a single-image delivery.
	if !s.Auto || s.Channel != "linkedin" || s.Account != p.author || s.ImageSetProof != "" || len(s.Images) != 0 {
		return failure("Account check", providerStatus{}, false)
	}
	if utf8.RuneCountInString(s.Alt) > 4086 {
		return core.Outcome{Status: core.Failed, Error: "Shorten LinkedIn alt text to 4,086 characters or fewer."}
	}
	urn, target, response := p.registerImage(ctx)
	if response.code != 200 || !imageURN.MatchString(urn) || !validUpload(target) {
		return failure("LinkedIn author or image registration", response, false)
	}
	response, _ = p.request(ctx, http.MethodPut, target, kind, data, nil)
	if response.code < 200 || response.code >= 300 {
		return failure("LinkedIn image upload", response, false)
	}
	if readyStatus, ok := p.ready(ctx, urn); !ok {
		return failure("LinkedIn image processing", readyStatus, false)
	}

	media := map[string]string{"id": urn}
	if s.Alt != "" {
		media["altText"] = s.Alt
	}
	return p.postContent(ctx, s, urn, map[string]any{"media": media})
}

func (p linkedin) registerImage(ctx context.Context) (string, string, providerStatus) {
	init, _ := json.Marshal(map[string]any{"initializeUploadRequest": map[string]string{"owner": p.author}})
	var upload struct {
		Value struct{ Image, UploadURL string }
	}
	response, _ := p.request(ctx, http.MethodPost, linkedinAPI+"images?action=initializeUpload", "application/json", init, &upload)
	return upload.Value.Image, upload.Value.UploadURL, response
}

func (p linkedin) postContent(ctx context.Context, s core.Snapshot, evidence string, content any) core.Outcome {
	payload, _ := json.Marshal(map[string]any{
		"author": p.author, "commentary": commentary(s.Caption),
		"visibility": "PUBLIC", "lifecycleState": "PUBLISHED",
		"distribution": map[string]any{"feedDistribution": "MAIN_FEED", "targetEntities": []string{}, "thirdPartyDistributionChannels": []string{}},
		"content":      content, "isReshareDisabledByAuthor": false,
	})
	if s.RecordAttempt != nil && s.RecordAttempt(ctx, p.author, evidence) != nil {
		return failure("Saving delivery details", providerStatus{}, false)
	}
	response, id := p.request(ctx, http.MethodPost, linkedinAPI+"posts", "application/json", payload, nil)
	if response.code != http.StatusCreated || !postURN.MatchString(id) {
		return failure("LinkedIn post", response, true)
	}
	return core.Outcome{Status: core.Published, Receipt: id}
}
