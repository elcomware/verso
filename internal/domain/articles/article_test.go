package articles_test

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/articles"
)

func TestEditorialDecisionUsesSavedRevision(t *testing.T) {
	now := time.Date(2030, 7, 10, 14, 0, 0, 0, time.UTC)
	body := articles.Article{
		Summary: articles.Summary{ID: "story", Title: "La rentrée", CMS: "manual", Site: "https://press.example.org", Zone: "Africa/Lome", ScheduledAt: "2030-07-10T16:00:00+01:00", Status: "confirmed", By: "stale", Receipt: "old"},
		Blocks:  []articles.Block{{ID: "intro", Kind: "paragraph", Text: "Bonjour."}},
	}
	saved, err := (articles.Article{}).Revise("save", articles.Decision{}, body, now)
	if err != nil || saved.Status != "draft" || saved.By != "" || saved.Receipt != "" || saved.Revision != 1 || saved.ScheduledAt != "2030-07-10T15:00:00Z" {
		t.Fatal("unexpected saved draft", saved, err)
	}
	body.Title = "Unsaved edit"
	review, err := saved.Revise("submit", articles.Decision{Revision: 1}, body, now)
	if err != nil || review.Status != "awaiting" || review.Title != saved.Title || saved.Status != "draft" {
		t.Fatal("review lost the saved draft", review, err)
	}
	if _, err = review.Revise("approve", articles.Decision{Revision: 1, By: "Reviewer"}, body, now); err != articles.ErrConflict {
		t.Fatal("stale approval", err)
	}
	approved, err := review.Revise("approve", articles.Decision{Revision: 2, By: " Reviewer "}, body, now)
	if err != nil || approved.By != "Reviewer" || approved.Status != "queued" || approved.Title != saved.Title {
		t.Fatal("unexpected approval", approved, err)
	}
	if _, err = approved.Revise("confirm", articles.Decision{Revision: 3}, body, now); err != articles.ErrSchedule {
		t.Fatal("accepted premature receipt", err)
	}
}

func TestBookCoverAndManualHandoff(t *testing.T) {
	cover := articles.BookCover{
		ISBN: "9780306406157", Template: "folio", Font: "serif", Align: "left", Graphic: "none",
		Front: "#234245", Back: "#234245", Spine: "#112244", Ink: "#FFFFFF", BackInk: "#FFFFFF", SpineInk: "#FFFFFF", Accent: "#12A478", SpineMM: 12, Scale: 100,
		Positions: map[string]articles.CoverBounds{"isbn": {X: 68, Y: 82, W: 28, H: 16}},
	}
	book := articles.Article{Summary: articles.Summary{ID: "guide", Kind: "book", CMS: "manual",
		Layout: &articles.BookLayout{Columns: 2, Accent: "#345678", Style: "journal", Cover: &cover}},
		Blocks: []articles.Block{{ID: "p1", Kind: "paragraph", Print: &articles.PrintBlock{Part: "front", PageTitle: "Preface", MatterGroup: "Opening pages"}}},
	}
	if err := book.ValidateDraft(); err != nil {
		t.Fatal(err)
	}
	book.Blocks[0].Print.MatterGroup = strings.Repeat("x", 101)
	if err := book.ValidateDraft(); err == nil {
		t.Fatal("oversize matter group accepted", err)
	}
	book.Blocks[0].Print.MatterGroup = "Opening pages"
	if err := book.ValidateSubmission(); err != articles.ErrInvalid {
		t.Fatal("book entered the article queue", err)
	}
	cover.ISBN = "9780306406151"
	if err := book.ValidateDraft(); err != articles.ErrInvalid {
		t.Fatal("bad ISBN was accepted", err)
	}
	cover.ISBN = "9780306406157"
	cover.Positions["isbn"] = articles.CoverBounds{X: 80, Y: 82, W: 28, H: 16}
	if err := book.ValidateDraft(); err != articles.ErrInvalid {
		t.Fatal("off-cover barcode was accepted", err)
	}
}

func TestUTF16RangesAndEquationFallback(t *testing.T) {
	text := "é😀x"
	if offsets := articles.TextOffsets(text); !slices.Equal(offsets, []int{0, 2, -1, 6, 7}) {
		t.Fatal(offsets)
	}
	draft := articles.Article{Summary: articles.Summary{ID: "mixed", CMS: "manual"},
		Blocks: []articles.Block{{ID: "first", Kind: "paragraph", Text: text, Runs: []articles.Run{{From: 1, To: 3, Bold: true}}}},
	}
	if err := draft.ValidateDraft(); err != nil {
		t.Fatal(err)
	}
	draft.Blocks[0].Runs[0].To = 2
	if err := draft.ValidateDraft(); err != articles.ErrContent {
		t.Fatal("split a surrogate pair", err)
	}
	if eq := articles.DisplayMath(`\frac{1}{2}`); !strings.Contains(eq, "<mfrac>") {
		t.Fatal(eq)
	}
	if eq := articles.DisplayMath(`\sqrt{<tag>`); eq != `<math display="block"><mtext>\sqrt{&lt;tag&gt;</mtext></math>` {
		t.Fatal(eq)
	}
}

func TestBookPhotoPageOnlyImage(t *testing.T) {
	book := articles.Article{Summary: articles.Summary{ID: "photo-guide", Kind: "book", CMS: "manual"},
		Blocks: []articles.Block{{ID: "image1", Kind: "image", Alt: "Courtyard", Print: &articles.PrintBlock{PhotoPage: true}}},
	}
	if err := book.ValidateDraft(); err != nil {
		t.Fatal("valid book image draft rejected", err)
	}
	book.Blocks[0].Kind = "paragraph"
	book.Blocks[0].Text = "A paragraph is not a photo."
	if err := book.ValidateDraft(); err == nil {
		t.Fatal("photo page accepted on a prose block")
	}
	book.Blocks[0].Kind = "image"
	book.Blocks[0].Text = ""
	book.Kind = "article"
	if err := book.ValidateDraft(); err == nil {
		t.Fatal("book-only print metadata accepted on an article")
	}
}
