package publishing

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

func instagramJPEG(t *testing.T, w, h int, shade uint8) []byte {
	t.Helper()
	img := image.NewGray(image.Rect(0, 0, w, h))
	img.SetGray(w/2, h/2, color.Gray{Y: shade})
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, img, nil); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func instagramFixture(t *testing.T) (instagramPost, instagramEvidence) {
	t.Helper()
	due := time.Date(2030, 1, 5, 13, 0, 0, 0, time.UTC)
	p := instagramPost{Workspace: "agency", ID: "job", Account: "@studio", Subject: "178414000001", Project: "source", Revision: 7,
		ScheduledAt: due, Caption: "Atelier à Lomé", DiscloseAI: true, Slides: []instagramSlide{
			{"p1", "Cover", instagramJPEG(t, 320, 400, 255)},
			{"p2", "Venue", instagramJPEG(t, 640, 800, 139)},
		}}
	m, err := prepareInstagramPost(p)
	if err != nil {
		t.Fatal(err)
	}
	e := instagramEvidence{Workspace: p.Workspace, Fingerprint: m.fingerprint(), Approver: "Lou", ApprovedAt: due.Add(-time.Hour), ConsentAt: due.Add(-time.Hour), Revision: 7,
		Plan: true, CanPublish: true, QuotaAvailable: true, TemporaryAccess: true, Grant: core.Grant{
			Channel: "instagram", Account: p.Account, Subject: p.Subject, Role: "creator", Approved: true, ExpiresAt: due.Add(time.Hour),
			Permissions: []string{"instagram_business_basic", "instagram_business_content_publish"}, MediaTypes: []string{"image/jpeg"}, MaxBytes: 8_000_000, MaxPixels: 3_000_000,
		}}
	return p, e
}

func instagramRun(t *testing.T) (*instagramRehearsal, instagramEvidence, instagramObservation) {
	t.Helper()
	p, e := instagramFixture(t)
	r, err := newInstagramRehearsal(p, p.ScheduledAt.Add(-time.Hour), e)
	if err != nil {
		t.Fatal(err)
	}
	lookup := &instagramLookup{ID: "9901", Subject: p.Subject, Type: "CAROUSEL_ALBUM", Caption: p.Caption, At: p.ScheduledAt}
	for _, s := range r.manifest.Images {
		lookup.Digests = append(lookup.Digests, s.Digest)
	}
	if lookup.Digests[0] == lookup.Digests[1] {
		t.Fatal("fixture requires distinct media")
	}
	return r, e, instagramObservation{Children: []string{"FINISHED", "FINISHED"}, Parent: "FINISHED", PostID: lookup.ID, Lookup: lookup}
}

func TestInstagramScheduledRehearsal(t *testing.T) {
	r, e, v := instagramRun(t)
	due := r.manifest.ScheduledAt
	step := func(offset time.Duration, phase string, refs int) {
		t.Helper()
		at := due.Add(offset)
		if err := r.tick(t.Context(), at, e, v); err != nil || r.phase != phase || len(r.temporary) != refs || at.Before(due) && r.attempts != 0 {
			t.Fatalf("at %v: phase=%s grants=%d attempts=%d err=%v", offset, r.phase, len(r.temporary), r.attempts, err)
		}
	}
	step(-11*time.Minute, core.Queued, 0)
	step(-10*time.Minute, instagramChildren, 2)
	step(-10*time.Minute+59*time.Second, instagramChildren, 2)
	v.Children[1] = "IN_PROGRESS"
	step(-9*time.Minute, instagramChildren, 1)
	if r.accessible(0, r.last) || !r.accessible(1, r.last) || r.accessible(1, r.deadline) {
		t.Fatal("temporary media outlived its grant")
	}
	v.Children[1] = "FINISHED"
	step(-8*time.Minute, instagramParent, 0)
	v.Parent = "IN_PROGRESS"
	step(-7*time.Minute, instagramParent, 0)
	v.Parent = "FINISHED"
	step(-6*time.Minute, instagramReady, 0)
	step(-time.Nanosecond, instagramReady, 0)
	step(0, instagramVerified, 0)
	if r.attempts != 1 || r.receipt != v.PostID {
		t.Fatal("missing fixture receipt")
	}
	if err := r.tick(t.Context(), due.Add(time.Second), e, v); err != core.ErrConflict || r.attempts != 1 {
		t.Fatal("duplicate simulation")
	}
}

func TestInstagramApprovalAndMedia(t *testing.T) {
	p, e := instagramFixture(t)
	start := p.ScheduledAt.Add(-time.Hour)
	for name, change := range map[string]func(*instagramPost){
		"order":   func(p *instagramPost) { slices.Reverse(p.Slides) },
		"copy":    func(p *instagramPost) { p.Caption += "!" },
		"alt":     func(p *instagramPost) { p.Slides[1].Alt += "!" },
		"pixels":  func(p *instagramPost) { p.Slides[0].JPEG = instagramJPEG(t, 320, 400, 55) },
		"page":    func(p *instagramPost) { p.Slides[0].Page = "elsewhere" },
		"time":    func(p *instagramPost) { p.ScheduledAt = p.ScheduledAt.Add(time.Minute) },
		"ai":      func(p *instagramPost) { p.DiscloseAI = false },
		"project": func(p *instagramPost) { p.Revision++ },
	} {
		t.Run(name, func(t *testing.T) {
			copy := p
			copy.Slides = slices.Clone(p.Slides)
			change(&copy)
			if _, err := newInstagramRehearsal(copy, start, e); err != core.ErrApproval {
				t.Fatal("changed approval accepted", err)
			}
		})
	}
	for name, media := range map[string][]byte{
		"wrong format":   []byte("not a jpeg"),
		"missing end":    p.Slides[0].JPEG[:120],
		"narrow":         instagramJPEG(t, 319, 350, 12),
		"oversize":       make([]byte, 8_000_001),
		"wide":           instagramJPEG(t, 1441, 1441, 12),
		"too tall":       instagramJPEG(t, 320, 401, 12),
		"different crop": instagramJPEG(t, 400, 400, 12),
		"panorama":       instagramJPEG(t, 800, 320, 12),
		"appended file":  bytes.Join([][]byte{p.Slides[0].JPEG, p.Slides[0].JPEG}, nil),
	} {
		t.Run(name, func(t *testing.T) {
			copy := p
			copy.Slides = slices.Clone(p.Slides)
			copy.Slides[1].JPEG = media
			if _, err := prepareInstagramPost(copy); err != core.ErrMedia {
				t.Fatal("unexpected media", err)
			}
		})
	}
	p.Slides = p.Slides[:1]
	if _, err := prepareInstagramPost(p); err != core.ErrMedia {
		t.Fatal("single item accepted")
	}
	for i := 1; i <= 20; i++ {
		p.Slides = append(p.Slides, instagramSlide{Page: fmt.Sprintf("slide%d", i), JPEG: p.Slides[0].JPEG})
	}
	if _, err := prepareInstagramPost(p); err != core.ErrMedia {
		t.Fatal("too many items accepted")
	}
	p.Slides = p.Slides[:20]
	if _, err := prepareInstagramPost(p); err != nil {
		t.Fatal(err)
	}
	p.Slides[1].Alt = strings.Repeat("é", 1001)
	if _, err := prepareInstagramPost(p); err != core.ErrMedia {
		t.Fatal("alt text limit")
	}
}

func TestInstagramRevocationAndFailure(t *testing.T) {
	for _, tc := range []struct {
		name   string
		change func(*instagramEvidence)
		want   error
	}{
		{"consent", func(e *instagramEvidence) { e.TemporaryAccess = false }, core.ErrConsent},
		{"grant", func(e *instagramEvidence) { e.Grant.Approved = false }, core.ErrGrant},
		{"role", func(e *instagramEvidence) { e.Grant.Role = "personal" }, core.ErrGrant},
		{"account", func(e *instagramEvidence) { e.Grant.Subject = "112233" }, core.ErrGrant},
		{"expired", func(e *instagramEvidence) { e.Grant.ExpiresAt = e.ApprovedAt }, core.ErrGrant},
		{"permissions", func(e *instagramEvidence) { e.Grant.Permissions = e.Grant.Permissions[:1] }, core.ErrGrant},
		{"plan", func(e *instagramEvidence) { e.Plan = false }, core.ErrAccess},
		{"workspace", func(e *instagramEvidence) { e.Workspace = "other" }, core.ErrAccess},
		{"posting rights", func(e *instagramEvidence) { e.CanPublish = false }, core.ErrAccess},
		{"changed revision", func(e *instagramEvidence) { e.Revision++ }, core.ErrApproval},
		{"withdrawn", func(e *instagramEvidence) { e.Fingerprint = "" }, core.ErrApproval},
		{"media", func(e *instagramEvidence) { e.Grant.MaxBytes = 10 }, core.ErrMedia},
		{"quota", func(e *instagramEvidence) { e.QuotaAvailable = false }, core.ErrCooldown},
	} {
		t.Run(tc.name, func(t *testing.T) {
			for _, stage := range []int{0, 1, 3} {
				r, e, v := instagramRun(t)
				due := r.manifest.ScheduledAt
				for i := 0; i < stage; i++ {
					if err := r.tick(t.Context(), due.Add(time.Duration(i-4)*time.Minute), e, v); err != nil {
						t.Fatal(err)
					}
				}
				tc.change(&e)
				if err := r.tick(t.Context(), due, e, v); !errors.Is(err, tc.want) || r.phase != core.Held || len(r.temporary) > 0 || r.attempts != 0 {
					t.Fatal(stage, err, r.phase)
				}
			}
		})
	}
	for _, status := range []string{"ERROR", "EXPIRED", "PUBLISHED", "IN_PROGRESS", "UNRECOGNISED"} {
		for _, parent := range []bool{true, false} {
			r, e, v := instagramRun(t)
			now := r.manifest.ScheduledAt
			if err := r.tick(t.Context(), now, e, v); err != nil {
				t.Fatal(err)
			}
			if parent {
				now = now.Add(time.Minute)
				if err := r.tick(t.Context(), now, e, v); err != nil {
					t.Fatal(err)
				}
				v.Parent = status
			} else {
				v.Children[1] = status
			}
			if err := r.tick(t.Context(), now.Add(instagramWindow), e, v); err == nil || r.attempts != 0 || len(r.temporary) > 0 {
				t.Fatal(status, parent)
			}
		}
	}
	r, e, v := instagramRun(t)
	if err := r.tick(t.Context(), r.manifest.ScheduledAt, e, v); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if err := r.tick(ctx, r.last, e, v); err != context.Canceled || r.phase != core.Cancelled || len(r.temporary) > 0 {
		t.Fatal("cancel", err)
	}
}

func TestInstagramUnknownNeverRepeats(t *testing.T) {
	for _, fault := range []string{"missing", "no lookup", "wrong ID", "wrong account", "wrong time", "wrong order", "wrong kind", "copy"} {
		r, e, v := instagramRun(t)
		due := r.manifest.ScheduledAt
		switch fault {
		case "missing":
			v.PostID = ""
		case "no lookup":
			v.Lookup = nil
		case "wrong ID":
			v.Lookup.ID = "1234"
		case "wrong account":
			v.Lookup.Subject = "999"
		case "wrong time":
			v.Lookup.At = due.Add(-time.Minute)
		case "wrong order":
			slices.Reverse(v.Lookup.Digests)
		case "wrong kind":
			v.Lookup.Type = "IMAGE"
		case "copy":
			v.Lookup.Caption = ""
		}
		for _, offset := range []int{-2, -1} {
			if err := r.tick(t.Context(), due.Add(time.Duration(offset)*time.Minute), e, v); err != nil {
				t.Fatal(err)
			}
		}
		if err := r.tick(t.Context(), due, e, v); err != core.ErrPending || r.phase != core.Unknown || r.receipt != "" || len(r.temporary) > 0 {
			t.Fatal(fault, err)
		}
		if err := r.tick(t.Context(), due.Add(time.Minute), e, v); err != core.ErrConflict || r.attempts != 1 {
			t.Fatal("repeated attempt", fault)
		}
	}
}

func TestInstagramTimeoutClearsAccess(t *testing.T) {
	for _, offset := range []time.Duration{-time.Second, instagramWindow + time.Second, core.LateLimit + time.Second} {
		r, e, v := instagramRun(t)
		due := r.manifest.ScheduledAt
		if err := r.tick(t.Context(), due, e, v); err != nil {
			t.Fatal(err)
		}
		if offset > 0 {
			v.Children[1] = "IN_PROGRESS"
			if err := r.tick(t.Context(), due.Add(instagramWindow-time.Second), e, v); err != nil {
				t.Fatal(err)
			}
		}
		if err := r.tick(t.Context(), due.Add(offset), e, v); err != core.ErrTime || r.phase != core.Held || len(r.temporary) > 0 || r.attempts != 0 {
			t.Fatal(offset, err)
		}
	}
}
