package campaign

import (
	"reflect"
	"testing"
)

func TestDateCorrectionDoesNotRewriteOutputs(t *testing.T) {
	before := Snapshot{"school", 7, []Fact{{ID: "open_day", Kind: "date", Date: "2027-02-12"}, {ID: "message", Kind: "message", EN: "Welcome", FR: "Bienvenue"}}}
	after := Snapshot{"school", 8, []Fact{{ID: "open_day", Kind: "date", Date: "2027-02-19"}, {ID: "message", Kind: "message", EN: "Welcome", FR: "Bienvenue"}}}
	link := Link{ID: "poster", FactID: "open_day", ProjectID: "poster", ProjectRevision: 2, SourceRevision: 7, Format: "poster", UnitID: "page", Field: "title", Locale: "en", Size: &Size{1080, 1350}}
	local := link
	local.ID = "local"
	local.Override = true
	local.Size = &Size{1080, 1080}
	local.Locale = "fr"
	video := link
	video.ID = "video"
	video.ProjectID = "video"
	video.Format = "video"
	video.Field = "narration"
	frozen := video
	frozen.ID = "sent"
	frozen.FrozenReleaseID = "release_1"
	stale := link
	stale.ID = "stale"
	stale.SourceRevision = 6
	unchanged := link
	unchanged.ID = "message"
	unchanged.FactID = "message"
	links := []Link{link, local, video, frozen, stale, unchanged}
	expected := []string{"review", "override", "review", "frozen", "conflict"}
	got, e := PlanChange(before, after, links)
	if e != nil || len(got) != len(expected) {
		t.Fatal(got, e)
	}
	for i, v := range got {
		if v.State != expected[i] || v.Before != "2027-02-12" || v.After != "2027-02-19" || v.ReapprovalRequired != (v.State == "review" || v.State == "conflict") {
			t.Fatal(v)
		}
	}
	if !reflect.DeepEqual(links[0], link) || !links[1].Override || links[3].FrozenReleaseID != "release_1" || before.Facts[0].Date != "2027-02-12" {
		t.Fatal("input mutated")
	}
	if CheckReview(got[0], 8, 2) != nil || CheckReview(got[0], 9, 2) == nil || CheckReview(got[0], 8, 3) == nil || CheckReview(got[1], 8, 2) == nil || CheckReview(got[3], 8, 2) == nil || CheckReview(got[4], 8, 2) == nil {
		t.Fatal("revision gate")
	}
	bad := after
	bad.Revision = 9
	if _, e := PlanChange(before, bad, links); e != ErrConflict {
		t.Fatal(e)
	}
	bad = after
	bad.Facts = append([]Fact(nil), after.Facts...)
	bad.Facts[0].Date = "2027-02-30"
	if _, e := PlanChange(before, bad, links); e != ErrInvalid {
		t.Fatal(e)
	}
	if _, e := PlanChange(before, after, append(links, link)); e != ErrInvalid {
		t.Fatal(e)
	}
}
func TestOnlyCorrectedLocaleAndExistingFactIdentity(t *testing.T) {
	b := Snapshot{"campaign", 1, []Fact{{ID: "message", Kind: "message", EN: "Hello", FR: "Bonjour"}}}
	a := Snapshot{"campaign", 2, []Fact{{ID: "message", Kind: "message", EN: "Hello", FR: "Salut"}}}
	l := Link{ID: "article", FactID: "message", ProjectID: "article", ProjectRevision: 1, SourceRevision: 1, Format: "article", UnitID: "paragraph", Field: "body", Locale: "en"}
	r := l
	r.ID = "fr"
	r.Locale = "fr"
	p, e := PlanChange(b, a, []Link{l, r})
	if e != nil || len(p) != 1 || p[0].LinkID != "fr" {
		t.Fatal(p, e)
	}
	a.Facts[0].ID = "new"
	if _, e := PlanChange(b, a, []Link{l, r}); e != ErrInvalid {
		t.Fatal(e)
	}
}
