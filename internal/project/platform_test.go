package project

import (
	"encoding/json"
	"testing"
)

func TestPlatformIndependentOfSize(t *testing.T) {
	p := designFixture(t)
	p.Format = "story"
	for _, name := range []string{"", "YouTube", "TikTok", "Instagram", "Other"} {
		p.Platform = name
		b, err := json.Marshal(p)
		if err != nil {
			t.Fatal(err)
		}
		var doc Project
		if err := json.Unmarshal(b, &doc); err != nil {
			t.Fatal(err)
		}
		if err := doc.Validate(); err != nil {
			t.Fatal(err)
		}
		if doc.Platform != name || doc.Format != "story" {
			t.Fatal("lost design destination")
		}
	}
	p.Platform = "unrecognised"
	if p.Validate() == nil {
		t.Fatal("invalid network accepted")
	}
}
