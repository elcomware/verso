package publishing

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"image"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

// Only the test fixture implements this interface. No provider configuration,
// credential or default network transport can select the image-set rehearsal.
type linkedinImageFixture interface {
	http.RoundTripper
	offlineLinkedInImages()
}

type linkedinFrame struct {
	Kind, Alt string
	Data      []byte
}

type linkedinSet struct {
	fixture linkedinImageFixture
	queue   *core.Queue
	author  string
	frames  []linkedinFrame
	// A separate review of every frame is mandatory. The saved queue approval
	// only covers the project revision, caption and first image.
	approved func(string) bool
}

func (x linkedinSet) Account() string { return x.author }

func (x linkedinSet) client() linkedin {
	if x.fixture == nil {
		return linkedin{}
	}
	return linkedin{author: x.author, version: "202611", client: &http.Client{
		Transport:     x.fixture,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}
}

type linkedinSetAttempt struct {
	Claim, Proof string
	IDs          []string
}

const linkedinSetMaxBytes = 32 << 20

// Frame hashes preserve order without embedding the media in the evidence.
func linkedinClaim(s core.Snapshot) string {
	raw, _ := json.Marshal([]any{"linkedin-images-v1", s.ID, s.Project, s.Channel, s.Account, s.Auto, s.Review, s.ScheduledAt.UnixMilli()})
	digest := sha256.Sum256(raw)
	return hex.EncodeToString(digest[:])
}

func linkedinSetProof(claim, caption, alt string, frames []linkedinFrame) string {
	h := sha256.New()
	enc := json.NewEncoder(h)
	_ = enc.Encode([]string{claim, caption, alt})
	for _, frame := range frames {
		_ = enc.Encode([]any{frame.Kind, frame.Alt, sha256.Sum256(frame.Data)})
	}
	return hex.EncodeToString(h.Sum(nil))
}

// Check all files before the first registration. Store the pixel counts so a
// lower grant can be enforced between uploads without decoding every file again.
func freezeLinkedinFrames(frames []linkedinFrame) ([]linkedinFrame, []int, error) {
	if len(frames) < 2 || len(frames) > 20 {
		return nil, nil, core.ErrMedia
	}
	total := 0
	for _, f := range frames {
		if len(f.Data) > core.MaxImage || len(f.Alt) > 8000 || !utf8.ValidString(f.Alt) || utf8.RuneCountInString(f.Alt) > 4086 ||
			(f.Kind != "image/jpeg" && f.Kind != "image/png") {
			return nil, nil, core.ErrMedia
		}
		total += len(f.Data)
		if total > linkedinSetMaxBytes {
			return nil, nil, core.ErrMedia
		}
	}
	out := slices.Clone(frames)
	pixels := make([]int, len(out))
	for i, f := range out {
		data := bytes.Clone(f.Data)
		cfg, kind, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil || "image/"+kind != f.Kind || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 8192 || cfg.Height > 8192 || cfg.Width*cfg.Height > 16_000_000 {
			return nil, nil, core.ErrMedia
		}
		if _, _, err = image.Decode(bytes.NewReader(data)); err != nil {
			return nil, nil, core.ErrMedia
		}
		out[i].Data = data
		pixels[i] = cfg.Width * cfg.Height
	}
	return out, pixels, nil
}

func (x linkedinSet) granted() (core.Grant, bool) {
	if x.fixture == nil || x.queue == nil || x.queue.Grants == nil || x.queue.Now == nil || !authorURN.MatchString(x.author) || !strings.HasPrefix(x.author, "urn:li:organization:") {
		return core.Grant{}, false
	}
	g := x.queue.Grants("linkedin", x.author)
	return g, g.Channel == "linkedin" && g.Approved && g.Account == x.author && g.Subject == x.author && g.Role == "administrator" && g.ExpiresAt.After(x.queue.Now()) &&
		slices.Contains(g.Permissions, "w_organization_social") && slices.Contains(g.Permissions, "r_organization_social") && slices.Contains(g.Permissions, "image-owner")
}

func (x linkedinSet) Publish(ctx context.Context, s core.Snapshot, kind string, data []byte) core.Outcome {
	if !s.Auto || s.Channel != "linkedin" || s.Account != x.author || s.Subject != x.author || !s.Approved || s.Review == nil || s.Review.Audience != "public" ||
		s.RecordAttempt == nil || x.approved == nil || !utf8.ValidString(s.Caption) {
		return core.Outcome{Status: core.Failed, Error: core.ErrApproval.Error()}
	}
	frames, pixels, err := freezeLinkedinFrames(x.frames)
	if err != nil || frames[0].Kind != kind || frames[0].Alt != s.Alt || !bytes.Equal(frames[0].Data, data) {
		return core.Outcome{Status: core.Failed, Error: core.ErrMedia.Error()}
	}
	attempt := linkedinSetAttempt{Claim: linkedinClaim(s)}
	attempt.Proof = linkedinSetProof(attempt.Claim, s.Caption, s.Alt, frames)
	allowed := func() bool {
		g, ok := x.granted()
		if !ok || !x.approved(attempt.Proof) || x.queue.Store == nil || ctx.Err() != nil {
			return false
		}
		for i, f := range frames {
			if !slices.Contains(g.MediaTypes, f.Kind) || g.MaxBytes < len(f.Data) || g.MaxPixels < pixels[i] {
				return false
			}
		}
		if x.queue.CanAutomate != nil && !x.queue.CanAutomate(ctx) || x.queue.Allowance != nil && x.queue.Allowance(ctx, s.Channel, true, s.Later) < 1 {
			return false
		}
		now := x.queue.Now()
		return !s.ScheduledAt.After(now) && now.Sub(s.ScheduledAt) <= core.LateLimit && x.queue.Store.CheckClaim(ctx, s, now) == nil
	}
	held := core.Outcome{Status: core.Failed, Error: "Review the LinkedIn image set, account and media permissions."}
	p := x.client()
	images := make([]map[string]string, 0, len(frames))
	usedTargets := map[string]bool{}
	for _, f := range frames {
		if !allowed() {
			return held
		}
		urn, target, status := p.registerImage(ctx)
		if status.code != http.StatusOK || !imageURN.MatchString(urn) || !validUpload(target) || usedTargets[target] || slices.Contains(attempt.IDs, urn) {
			return failure("LinkedIn image registration", status, false)
		}
		if !allowed() {
			return held
		}
		usedTargets[target] = true
		status, _ = p.request(ctx, http.MethodPut, target, f.Kind, f.Data, nil)
		if status.code < 200 || status.code >= 300 {
			return failure("LinkedIn image upload", status, false)
		}
		// The fixture advances processing on each read without sleeping.
		for poll := 1; ; poll++ {
			if !allowed() {
				return held
			}
			var media struct{ Owner, ID, Status string }
			status, _ = p.request(ctx, http.MethodGet, linkedinAPI+"images/"+url.QueryEscape(urn), "", nil, &media)
			if status.code != http.StatusOK || media.ID != urn || media.Owner != x.author {
				return failure("LinkedIn image ownership", status, false)
			}
			if media.Status == "AVAILABLE" {
				break
			}
			if poll >= 3 || (media.Status != "WAITING_UPLOAD" && media.Status != "PROCESSING") {
				return failure("LinkedIn image processing", status, false)
			}
		}
		imageRef := map[string]string{"id": urn}
		if f.Alt != "" {
			imageRef["altText"] = f.Alt
		}
		images = append(images, imageRef)
		attempt.IDs = append(attempt.IDs, urn)
	}
	if !allowed() {
		return held
	}
	record, _ := json.Marshal(attempt)
	return p.postContent(ctx, s, string(record), map[string]any{"multiImage": map[string]any{"images": images}})
}

func (x linkedinSet) Verify(ctx context.Context, r core.Review, receipt string) core.Outcome {
	var a linkedinSetAttempt
	unknown := core.Outcome{Status: core.Unknown}
	if _, ok := x.granted(); !ok || !postURN.MatchString(receipt) || r.Channel != "linkedin" || r.Author != x.author || r.Account != x.author ||
		json.Unmarshal([]byte(r.Media), &a) != nil || x.approved == nil || !x.approved(a.Proof) || len(a.IDs) < 2 || len(a.IDs) > 20 || len(a.IDs) != len(x.frames) || x.frames[0].Alt != r.Alt ||
		a.Proof != linkedinSetProof(a.Claim, r.Caption, r.Alt, x.frames) {
		return unknown
	}
	for i, id := range a.IDs {
		if !imageURN.MatchString(id) || slices.Contains(a.IDs[:i], id) {
			return unknown
		}
	}
	var post struct {
		ID, Author, LifecycleState, Visibility, Commentary string
		CreatedAt                                          int64
		LifecycleStateInfo                                 struct{ IsEditedByAuthor bool }
		Content                                            struct {
			MultiImage struct {
				Images []struct {
					ID             string
					AltText        *string
					TaggedEntities []json.RawMessage
				}
			}
		}
	}
	status, _ := x.client().request(ctx, http.MethodGet, linkedinAPI+"posts/"+url.QueryEscape(receipt), "", nil, &post)
	images := post.Content.MultiImage.Images
	matched := post.ID == receipt && post.Author == x.author && post.LifecycleState == "PUBLISHED" && post.Visibility == "PUBLIC" && !post.LifecycleStateInfo.IsEditedByAuthor &&
		withinAttempt(r.At, time.UnixMilli(post.CreatedAt)) && post.Commentary == commentary(r.Caption) && len(images) == len(a.IDs)
	for i, ref := range images {
		if !matched || ref.ID != a.IDs[i] || len(ref.TaggedEntities) > 0 || (ref.AltText != nil && *ref.AltText != x.frames[i].Alt) {
			matched = false
			break
		}
	}
	return evidence(status, receipt, matched)
}
