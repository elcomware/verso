package project

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestChannelCaptionsAndApprovedCopy(t *testing.T) {
	doc := designFixture(t)
	short, blank := "👋 Lomé", ""
	doc.Pages[0].ChannelCaptions = ChannelCaptions{"fr": {"linkedin": &short}, "en": {"linkedin": &blank}}
	doc.ApprovedCopy = ApprovedCopy{{"hashtag", "#Lomé"}, {"mention", "@team@studio.example"}, {"link", "https://studio.example/été?q=a#b"}, {"cta", "Venez demain"}}
	raw, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err = json.Unmarshal(raw, &restored); err != nil {
		t.Fatal(err)
	}
	if restored.Validate() != nil || *restored.Pages[0].ChannelCaptions["fr"]["linkedin"] != short || *restored.Pages[0].ChannelCaptions["en"]["linkedin"] != "" || len(restored.ApprovedCopy) != 4 || restored.ApprovedCopy[3].Value != "Venez demain" {
		t.Fatal("lost channel captions or project terms")
	}
}

func TestInvalidPostCopy(t *testing.T) {
	tooLong, ok := strings.Repeat("👋", 2001), "Hello"
	for _, v := range []ChannelCaptions{
		{}, {"fr": {}}, {"fr": {"x": nil}}, {"fr": {"linkedin": &tooLong}}, {"es": {"x": &ok}}, {"fr": {"unknown": &ok}}, {"fr": {"LinkedIn": &ok}},
	} {
		doc := designFixture(t)
		doc.Pages[0].ChannelCaptions = v
		if doc.Validate() == nil {
			t.Fatalf("accepted %v", v)
		}
	}
	for _, v := range []ApprovedCopy{
		{}, {{"hashtag", "@name"}}, {{"mention", "@bad handle"}}, {{"hashtag", "#one"}, {"hashtag", "#one"}}, {{"link", "http://example.org"}}, {{"link", "https://user@example.org"}}, {{"link", "https://example.org/a b"}}, {{"cta", ""}}, {{"cta", "one\ntwo"}}, {{"cta", strings.Repeat("👋", 121)}}, {{"unknown", "hello"}},
	} {
		doc := designFixture(t)
		doc.ApprovedCopy = v
		if doc.Validate() == nil {
			t.Fatalf("accepted %v", v)
		}
	}
}
