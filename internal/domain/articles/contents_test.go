package articles

import (
	"encoding/json"
	"testing"
)

func TestContentsRoundTrip(t *testing.T) {
	layout := BookLayout{Columns: 1, Accent: "#123456", Style: "classic", Contents: true, ContentsOptions: &ContentsOptions{
		Title: "Guide de lecture", Include: "pages", Numbers: true, Links: true, List: "numbered", Font: "sans", Leader: "dots",
	}}
	data, err := json.Marshal(layout)
	if err != nil {
		t.Fatal(err)
	}
	var read BookLayout
	if json.Unmarshal(data, &read) != nil || !read.valid() || read.ContentsOptions == nil || *read.ContentsOptions != *layout.ContentsOptions {
		t.Fatal("The book lost its navigation settings")
	}
	read.ContentsOptions.Leader = "unsupported"
	if read.valid() {
		t.Fatal("Unknown navigation leader was accepted")
	}
}
