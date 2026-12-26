package project

import (
	"encoding/json"
	"errors"
	"reflect"
	"strings"
	"testing"
)

func TestReviewCommentsReorderAndRestore(t *testing.T) {
	doc := designFixture(t)
	first := doc.Pages[0]
	second, third := first, first
	second.ID, third.ID = "second", "third"
	doc.Pages = []Page{first, second, third}
	at, offset := 8000, 3000
	doc.ReviewComments = ReviewComments{
		{ID: "a", ProjectID: doc.ID, Revision: 7, PageID: third.ID, PageNumber: 3, Text: "À vérifier", Locale: "fr", State: "open", CreatedMs: 50},
		{ID: "b", ProjectID: doc.ID, Revision: 9, PageID: second.ID, PageNumber: 2, Moment: &CommentMoment{AtMs: &at, OffsetMs: &offset}, Text: "Hold this frame", Locale: "en", State: "resolved", CreatedMs: 60},
	}
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	doc.Pages = []Page{third, first, second}
	doc.ID = "restored"
	raw, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err := json.Unmarshal(raw, &restored); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(restored.ReviewComments, doc.ReviewComments) {
		t.Fatal("lost original page, time or revision")
	}
	if err := restored.Validate(); err != nil {
		t.Fatal(err)
	}
	// Deleted page comments remain readable as part of the original revision.
	restored.Pages = restored.Pages[:1]
	if err := restored.Validate(); err != nil {
		t.Fatal(err)
	}
}

func TestReviewCommentsValidation(t *testing.T) {
	doc := designFixture(t)
	zero, negative, limit := 0, -1, 15000
	item := ReviewComment{ID: "a", ProjectID: doc.ID, Revision: 7, PageID: "intro", PageNumber: 1, Moment: &CommentMoment{AtMs: &zero, OffsetMs: &zero}, Text: strings.Repeat("👋", 600), Locale: "fr", State: "open", CreatedMs: 1}
	doc.ReviewComments = ReviewComments{item}
	if err := doc.Validate(); err != nil {
		t.Fatal("valid first frame rejected", err)
	}
	for name, change := range map[string]func(*ReviewComment){
		"revision":        func(c *ReviewComment) { c.Revision = 0 },
		"project":         func(c *ReviewComment) { c.ProjectID = "" },
		"page":            func(c *ReviewComment) { c.PageID = "/" },
		"date":            func(c *ReviewComment) { c.CreatedMs = 0 },
		"empty":           func(c *ReviewComment) { c.Text = " " },
		"length":          func(c *ReviewComment) { c.Text += "!" },
		"locale":          func(c *ReviewComment) { c.Locale = "es" },
		"state":           func(c *ReviewComment) { c.State = "approved" },
		"impossible page": func(c *ReviewComment) { c.PageNumber = 2 },
		"missing offset":  func(c *ReviewComment) { c.Moment = &CommentMoment{AtMs: &zero} },
		"negative":        func(c *ReviewComment) { c.Moment = &CommentMoment{AtMs: &negative, OffsetMs: &negative} },
		"offset limit":    func(c *ReviewComment) { c.Moment = &CommentMoment{AtMs: &limit, OffsetMs: &limit} },
	} {
		doc.ReviewComments = ReviewComments{item}
		change(&doc.ReviewComments[0])
		if !errors.Is(doc.Validate(), ErrInvalid) {
			t.Errorf("accepted %s", name)
		}
	}
	for _, items := range []ReviewComments{{}, {item, item}, make(ReviewComments, 151)} {
		doc.ReviewComments = items
		if !errors.Is(doc.Validate(), ErrInvalid) {
			t.Fatal("accepted malformed list")
		}
	}
	doc.Schema = 1
	doc.Pages[0].Layers = nil
	doc.Pages[0].Style = 5
	doc.ReviewComments = ReviewComments{item}
	if !errors.Is(doc.Validate(), ErrInvalid) {
		t.Fatal("accepted annotations in legacy format")
	}
	doc.ReviewComments = nil
	if err := doc.Validate(); err != nil {
		t.Fatal("legacy project no longer readable", err)
	}
}
