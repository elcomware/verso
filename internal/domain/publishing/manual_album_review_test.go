package publishing

import (
	"encoding/base64"
	"errors"
	"image/color"
	"strings"
	"testing"
	"time"
)

func reviewFixture() (ManualAlbumReviewInput, time.Time) {
	now := time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC)
	return ManualAlbumReviewInput{ID: "delivery", Project: "Built for learning", Caption: "Read every slide. École!", Audience: "public", Target: Target{ID: "profile", Channel: "linkedin", Name: "Atelier Amani", Handle: "atelier-amani", Kind: "organisation"}, ScheduledAt: now.Add(time.Hour), TimeZone: "Africa/Lome", LocalTime: "2027-01-01T13:00"}, now
}

func TestManualAlbumReviewBindsExactTargetAndAllMedia(t *testing.T) {
	input, now := reviewFixture()
	album := archiveAlbum(t)
	candidate, err := PrepareManualAlbumReview(album, input, now)
	if err != nil {
		t.Fatal(err)
	}
	proof := candidate.Record()
	if proof.Version != 1 || proof.ID != input.ID || proof.ArtifactProof != album.Manifest().Proof || proof.FrameCount != 2 || !ValidManualAlbumProof(proof.CreativeProof) || !ValidManualAlbumProof(proof.Fingerprint) || proof.Target != input.Target {
		t.Fatalf("wrong record %+v", proof)
	}
	// An exact creative copy has the same content digest, but a different
	// source revision/page identity requires a new named review.
	var frames []ManualAlbumInput
	source := album.Manifest().Source
	source.Revision++
	for i, frame := range album.Manifest().Frames {
		data, _ := album.Frame(i)
		frames = append(frames, ManualAlbumInput{PageID: frame.PageID, Alt: frame.Alt, Image: "data:" + frame.Kind + ";base64," + base64.StdEncoding.EncodeToString(data)})
	}
	copyAlbum, err := FreezeManualAlbum(source, frames)
	if err != nil {
		t.Fatal(err)
	}
	copyReview, err := PrepareManualAlbumReview(copyAlbum, input, now)
	if err != nil {
		t.Fatal(err)
	}
	if copyReview.Record().CreativeProof != proof.CreativeProof || copyReview.Record().Fingerprint == proof.Fingerprint {
		t.Fatal("source revision should affect approval, not creative duplicate identity")
	}
	// Changes beyond the cover must not be dropped from creative identity.
	frames[1].Alt = "Revised second slide"
	changed, err := FreezeManualAlbum(source, frames)
	if err != nil {
		t.Fatal(err)
	}
	changedReview, err := PrepareManualAlbumReview(changed, input, now)
	if err != nil {
		t.Fatal(err)
	}
	if changedReview.Record().CreativeProof == proof.CreativeProof || changedReview.Record().Fingerprint == proof.Fingerprint {
		t.Fatal("second slide alt unbound")
	}
	frames[1].Alt = album.Manifest().Frames[1].Alt
	originalSecond := frames[1].Image
	frames[1].Image = albumPNG(t, color.RGBA{R: 200, A: 255})
	differentSecond, err := FreezeManualAlbum(source, frames)
	if err != nil {
		t.Fatal(err)
	}
	differentReview, err := PrepareManualAlbumReview(differentSecond, input, now)
	if err != nil || differentReview.Record().CreativeProof == proof.CreativeProof || differentReview.Record().Fingerprint == proof.Fingerprint {
		t.Fatal("second slide bytes unbound", err)
	}
	frames[1].Image = originalSecond
	frames[0], frames[1] = frames[1], frames[0]
	source.PageIDs = []string{frames[0].PageID, frames[1].PageID}
	reorder, err := FreezeManualAlbum(source, frames)
	if err != nil {
		t.Fatal(err)
	}
	reorderReview, err := PrepareManualAlbumReview(reorder, input, now)
	if err != nil {
		t.Fatal(err)
	}
	if reorderReview.Record().CreativeProof == proof.CreativeProof {
		t.Fatal("order unbound")
	}
	for name, mutate := range map[string]func(*ManualAlbumReviewInput){
		"time": func(i *ManualAlbumReviewInput) {
			i.ScheduledAt = i.ScheduledAt.Add(time.Minute)
			i.LocalTime = "2027-01-01T13:01"
		},
		"timezone":      func(i *ManualAlbumReviewInput) { i.TimeZone = "UTC" },
		"id":            func(i *ManualAlbumReviewInput) { i.ID = "another" },
		"label":         func(i *ManualAlbumReviewInput) { i.Project = "Edited title" },
		"audience":      func(i *ManualAlbumReviewInput) { i.Audience = "limited" },
		"target id":     func(i *ManualAlbumReviewInput) { i.Target.ID = "other" },
		"target handle": func(i *ManualAlbumReviewInput) { i.Target.Handle = "other" },
		"target kind":   func(i *ManualAlbumReviewInput) { i.Target.Kind = "profile" },
		"target name":   func(i *ManualAlbumReviewInput) { i.Target.Name = "Different organisation" },
	} {
		t.Run(name, func(t *testing.T) {
			v := input
			mutate(&v)
			next, err := PrepareManualAlbumReview(album, v, now)
			if err != nil || next.Record().Fingerprint == proof.Fingerprint || next.Record().CreativeProof != proof.CreativeProof {
				t.Fatalf("review binding failed: %v", err)
			}
		})
	}
	changedInput := input
	changedInput.Caption += "!"
	next, err := PrepareManualAlbumReview(album, changedInput, now)
	if err != nil || next.Record().CreativeProof == proof.CreativeProof || next.Record().Fingerprint == proof.Fingerprint {
		t.Fatal("caption unbound", err)
	}
	proof.Source.PageIDs[0] = "tampered"
	if candidate.Record().Source.PageIDs[0] != "cover" {
		t.Fatal("mutable source escaped")
	}
}

func TestManualAlbumReviewFailsClosed(t *testing.T) {
	input, now := reviewFixture()
	a := archiveAlbum(t)
	for name, mutate := range map[string]func(*ManualAlbumReviewInput){
		"unsafe ID":          func(i *ManualAlbumReviewInput) { i.ID = "../bad" },
		"empty label":        func(i *ManualAlbumReviewInput) { i.Project = "  " },
		"invalid caption":    func(i *ManualAlbumReviewInput) { i.Caption = "\xff" },
		"long caption":       func(i *ManualAlbumReviewInput) { i.Caption = strings.Repeat("a", 32001) },
		"invalid audience":   func(i *ManualAlbumReviewInput) { i.Audience = "unknown" },
		"not a named target": func(i *ManualAlbumReviewInput) { i.Target.ID = "" },
		"invalid handle":     func(i *ManualAlbumReviewInput) { i.Target.Handle = "https://example.org" },
		"target unsupported": func(i *ManualAlbumReviewInput) { i.Target.Channel = "youtube"; i.Target.Kind = "channel" },
		"zero time":          func(i *ManualAlbumReviewInput) { i.ScheduledAt = time.Time{} },
		"stale time": func(i *ManualAlbumReviewInput) {
			i.ScheduledAt = now.Add(-LateLimit - time.Second)
			i.LocalTime = "2027-01-01T11:44"
		},
		"local time mismatch": func(i *ManualAlbumReviewInput) { i.LocalTime = "2027-01-01T14:00" },
		"missing wall time":   func(i *ManualAlbumReviewInput) { i.LocalTime = "" },
		"implicit zone":       func(i *ManualAlbumReviewInput) { i.TimeZone = "Local" },
	} {
		t.Run(name, func(t *testing.T) {
			v := input
			mutate(&v)
			if _, err := PrepareManualAlbumReview(a, v, now); err == nil {
				t.Fatal("accepted invalid review")
			}
		})
	}
	if _, err := PrepareManualAlbumReview(ManualAlbum{}, input, now); !errors.Is(err, ErrMedia) {
		t.Fatal("accepted missing album", err)
	}
	candidate, err := PrepareManualAlbumReview(a, input, now)
	if err != nil {
		t.Fatal(err)
	}
	proof := candidate.Record().Fingerprint
	for _, tc := range []struct {
		proof, name string
		reviewed    bool
		at          time.Time
	}{
		{strings.Repeat("f", 64), "Editor", true, now},
		{proof, "", true, now},
		{proof, "Editor\nForged", true, now},
		{proof, "\xff", true, now},
		{proof, "Editor", false, now},
		{proof, "Editor", true, time.Time{}},
		{proof, "Editor", true, now.Add(-time.Second)},
	} {
		if _, err := candidate.Acknowledge(tc.proof, tc.name, tc.reviewed, tc.at); !errors.Is(err, ErrApproval) {
			t.Fatalf("accepted invalid acknowledgement %v", err)
		}
	}
	decision, err := candidate.Acknowledge(proof, " Editor ", true, now)
	if err != nil || decision.Fingerprint != proof || decision.Approver != "Editor" || !decision.AcknowledgedAt.Equal(now) {
		t.Fatal("named local evidence incorrect", err)
	}
	if _, err := (ManualAlbumReview{}).Acknowledge("", "Editor", true, now); !errors.Is(err, ErrApproval) {
		t.Fatal("empty candidate approved", err)
	}
}
