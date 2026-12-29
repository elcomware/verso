package project

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestCopyOverridesRoundTrip(t *testing.T) {
	doc := designFixture(t)
	local, blank := "Salut", ""
	doc.Pages[0].CopyOverrides = CopyOverrides{
		"story":          {"fr": {"title": {Value: &local, Runs: []Span{{From: 1, To: 4}}}}},
		"custom-800x600": {"en": {"caption": {Value: &blank}}},
	}
	raw, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var next Project
	if err = json.Unmarshal(raw, &next); err != nil {
		t.Fatal(err)
	}
	page := next.Pages[0]
	title := page.CopyOverrides["story"]["fr"]["title"]
	if next.Validate() != nil || page.FR.Title != "👋 Lomé" || *title.Value != local || title.Runs[0].To != 4 || *page.CopyOverrides["custom-800x600"]["en"]["caption"].Value != "" {
		t.Fatal("lost local or shared copy")
	}
}

func TestCopyOverridesValidation(t *testing.T) {
	s := "👋"
	large := strings.Repeat("😀", 2001)
	for _, v := range []CopyOverrides{
		{}, {"square": {}}, {"square": {"fr": {}}},
		{"unknown": {"fr": {"title": {Value: &s}}}},
		{"custom-01x600": {"en": {"title": {Value: &s}}}},
		{"wide": {"es": {"title": {Value: &s}}}},
		{"wide": {"en": {"unknown": {Value: &s}}}},
		{"wide": {"en": {"title": {}}}},
		{"wide": {"fr": {"caption": {Value: &large}}}},
		{"wide": {"fr": {"alt": {Value: &s, Runs: []Span{{From: 0, To: 2}}}}}},
		{"wide": {"fr": {"title": {Value: &s, Runs: []Span{{From: 0, To: 3}}}}}},
		{"wide": {"fr": {"title": {Value: &s, Runs: []Span{{From: 0, To: 2}, {From: 1, To: 2}}}}}},
	} {
		doc := designFixture(t)
		doc.Pages[0].CopyOverrides = v
		if doc.Validate() == nil {
			t.Fatalf("accepted invalid override %v", v)
		}
	}
}
