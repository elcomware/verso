package project

import (
	"strconv"
	"testing"
)

func TestVideoLimitSeparateFromDesign(t *testing.T) {
	doc := designFixture(t)
	pg := doc.Pages[0]
	pg.Duration = 8
	doc.Pages = nil
	for i := 0; i < 150; i++ {
		pg.ID = "scene-" + strconv.Itoa(i)
		doc.Pages = append(doc.Pages, pg)
	}
	if doc.Validate() == nil {
		t.Fatal("150 plain design pages accepted")
	}
	doc.VideoProject = true
	doc.Captions = &Captions{Cues: []Cue{{Start: 1198000, End: 1200000, Text: "The end"}}}
	at, offset := 1199999, 7999
	doc.ReviewComments = ReviewComments{{ID: "a", ProjectID: doc.ID, Revision: 1, PageID: pg.ID, PageNumber: 150, Moment: &CommentMoment{AtMs: &at, OffsetMs: &offset}, Text: "Last frame", State: "open", Locale: "en", CreatedMs: 1}}
	if err := doc.Validate(); err != nil {
		t.Fatalf("150 scenes, 1200s: %v", err)
	}
	doc.VideoProject = false
	doc.ContentType = "video"
	if err := doc.Validate(); err != nil {
		t.Fatalf("older content type: %v", err)
	}
	doc.Pages[0].Duration = 9
	if doc.Validate() == nil {
		t.Fatal("1201 seconds accepted")
	}
	doc.Pages[0].Duration = 1
	pg.ID = "extra"
	pg.Duration = 1
	doc.Pages = append(doc.Pages, pg)
	if doc.Validate() == nil {
		t.Fatal("151 scenes accepted")
	}
}
