package project

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestManualCaptionFormattingRoundTrip(t *testing.T) {
	doc := designFixture(t)
	doc.Pages[0].CaptionFormatting = CaptionFormatting{"en": {"format:portrait": {{Mark: "bold", Text: "Aïcha"}, {Mark: "text", Text: " 🌿"}}, "channel:linkedin": {{Mark: "bold", Text: "Notes"}}}}
	raw, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err = json.Unmarshal(raw, &restored); err != nil || restored.Validate() != nil {
		t.Fatalf("formatting round trip: %v", err)
	}
	if restored.Pages[0].CaptionFormatting["en"]["format:portrait"][1].Text != " 🌿" {
		t.Fatal("lost manual caption")
	}
	for _, invalid := range []CaptionFormatting{
		{}, {"en": {}}, {"es": {"format:portrait": {{Mark: "bold", Text: "a"}}}},
		{"en": {"channel:unknown": {{Mark: "bold", Text: "a"}}}},
		{"en": {"format:custom-0x0": {{Mark: "bold", Text: "a"}}}},
		{"en": {"format:portrait": {{Mark: "html", Text: "a"}}}},
		{"en": {"format:portrait": {{Mark: "bold", Text: ""}}}},
		{"en": {"format:portrait": {{Mark: "bold", Text: strings.Repeat("👋", 2001)}}}},
	} {
		doc.Pages[0].CaptionFormatting = invalid
		if doc.Validate() == nil {
			t.Fatalf("accepted malformed formatting")
		}
	}
}

func TestManualCaptionFormattingRejectsInvalidWireShape(t *testing.T) {
	for _, raw := range []string{
		`null`,
		`{"en":{"format:portrait":[{"mark":"bold","text":"a","html":"<b>"}]}}`,
		`{"en":{"format:portrait":[{"mark":"text","text":"no emphasis"}]}}`,
		`{"en":{"format:portrait":[{"mark":"bold","text":null}]}}`,
	} {
		var f CaptionFormatting
		if json.Unmarshal([]byte(raw), &f) == nil {
			t.Fatal("accepted invalid wire shape")
		}
	}
}
