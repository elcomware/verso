package project

import (
	"encoding/json"
	"testing"
)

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
