package project

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

func TestCollectionMetadataRoundTrip(t *testing.T) {
	doc := designFixture(t)
	doc.Pages[0].CollectionName = "Resort 27"
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var restored Project
	if err := json.Unmarshal(raw, &restored); err != nil {
		t.Fatal(err)
	}
	if err := restored.Validate(); err != nil || !reflect.DeepEqual(doc, restored) {
		t.Fatalf("collection metadata did not round trip: %v", err)
	}
	for _, name := range []string{" ", "name ", "one\ntwo", "x\u007fy", "x\u0085y", strings.Repeat("a", 81), strings.Repeat("😀", 41)} {
		doc.Pages[0].CollectionName = name
		if doc.Validate() == nil {
			t.Fatalf("invalid collection accepted: %q", name)
		}
	}
	doc.Pages[0].CollectionName = ""
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
}
