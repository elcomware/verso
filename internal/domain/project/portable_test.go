package project

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestPortableCreativeMode(t *testing.T) {
	p := designFixture(t)
	p.ContentType = "video"
	for _, mode := range []string{"", "video", "whiteboard", "2d", "3d"} {
		p.CreativeMode = mode
		data, err := json.Marshal(p)
		if err != nil {
			t.Fatal(err)
		}
		if bytes.Contains(data, []byte(`"creativeMode"`)) != (mode != "") {
			t.Fatalf("unexpected creativeMode field for %q", mode)
		}
		var saved Project
		if err := json.Unmarshal(data, &saved); err != nil {
			t.Fatal(err)
		}
		if saved.CreativeMode != mode || saved.Validate() != nil {
			t.Fatalf("lost or rejected creative mode %q", mode)
		}
	}
	for _, mode := range []string{"edit", "doodle", "animate", "3D"} {
		p.CreativeMode = mode
		if p.Validate() != ErrInvalid {
			t.Fatalf("accepted non-canonical creative mode %q", mode)
		}
	}
	p.ContentType = "poster"
	p.CreativeMode = "3d"
	if p.Validate() != ErrInvalid {
		t.Fatal("accepted video workspace on a poster")
	}
}

func TestPortableMotionScript(t *testing.T) {
	p := designFixture(t)
	p.VideoProject = true
	p.CreativeMode = "whiteboard"
	p.NarrationScript = map[string][]string{"en": {"Offline"}, "fr": {"Hors ligne"}}
	data, err := json.Marshal(p)
	var copy Project
	if err != nil || json.Unmarshal(data, &copy) != nil || copy.Validate() != nil || copy.CreativeMode != "whiteboard" || copy.NarrationScript["fr"][0] != "Hors ligne" {
		t.Fatal("lost motion metadata")
	}
	copy.CreativeMode = "unsupported"
	if copy.Validate() == nil {
		t.Fatal("invalid mode")
	}
	copy.CreativeMode = "2d"
	copy.NarrationScript["invalid"] = []string{"no"}
	if copy.Validate() == nil {
		t.Fatal("invalid script")
	}
}
