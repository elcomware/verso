package projectsync

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestTrackEQWire(t *testing.T) {
	var mix AudioMix
	if err := json.Unmarshal([]byte(`{"approved":true,"eq":[{"hz":160,"db":-9,"q":1},{"hz":1400,"db":6,"q":1},{"hz":6500,"db":-6,"q":2}]}`), &mix); err != nil || !mix.valid("voice") {
		t.Fatalf("valid eq: %v", err)
	}
	raw, err := json.Marshal(mix)
	if err != nil || !strings.Contains(string(raw), `"eq":`) {
		t.Fatal("lost EQ")
	}
	for _, bad := range []string{`[{"hz":160,"q":1},{"hz":1400,"db":6,"q":1},{"hz":6500,"db":-6,"q":2}]`, `[{"hz":160,"db":null,"q":1},{"hz":1400,"db":6,"q":1},{"hz":6500,"db":-6,"q":2}]`, `null`, `[]`, `[{"hz":160,"db":99,"q":1}]`, `[{"hz":160,"db":99,"q":1},{"hz":1400,"db":6,"q":1},{"hz":6500,"db":-6,"q":2}]`, `[{"hz":160,"db":-9,"q":1,"extra":1},{"hz":1400,"db":6,"q":1},{"hz":6500,"db":-6,"q":2}]`} {
		var badMix AudioMix
		if json.Unmarshal([]byte(`{"approved":true,"eq":`+bad+`}`), &badMix) == nil && badMix.valid("voice") {
			t.Fatalf("accepted invalid EQ %s", bad)
		}
	}
	legacy, _ := json.Marshal(AudioMix{Approved: true})
	if strings.Contains(string(legacy), "eq") {
		t.Fatal("legacy track changed")
	}
}
