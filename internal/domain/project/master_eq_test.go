package project

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestMasterEQ(t *testing.T) {
	p := designFixture(t)
	p.VideoProject = true
	raw, _ := json.Marshal(p)
	eq := `[{"hz":160,"db":-6,"q":2},{"hz":1400,"db":6,"q":2},{"hz":6500,"db":-3,"q":2}]`
	with := func(raw []byte, bands string) []byte {
		return []byte(strings.TrimSuffix(string(raw), "}") + `,"masterEq":` + bands + "}")
	}
	var reopened Project
	if err := json.Unmarshal(with(raw, eq), &reopened); err != nil || reopened.Validate() != nil {
		t.Fatalf("valid master EQ rejected: %v", err)
	}
	encoded, _ := json.Marshal(reopened)
	if !strings.Contains(string(encoded), `"masterEq":`) {
		t.Fatal("lost master EQ")
	}
	for _, bad := range []string{"null", "[]", `[{"hz":160,"q":2},{"hz":1400,"db":6,"q":2},{"hz":6500,"db":-3,"q":2}]`, strings.Replace(eq, `"db":-6`, `"db":null`, 1), strings.Replace(eq, `"db":-6`, `"db":-99`, 1)} {
		var malformed Project
		if json.Unmarshal(with(raw, bad), &malformed) == nil && malformed.Validate() == nil {
			t.Fatalf("accepted %s", bad)
		}
	}
	p.VideoProject = false
	nonvideo, _ := json.Marshal(p)
	var invalid Project
	if json.Unmarshal(with(nonvideo, eq), &invalid) == nil && invalid.Validate() == nil {
		t.Fatal("nonvideo master EQ accepted")
	}
	if strings.Contains(string(raw), `"masterEq"`) {
		t.Fatal("legacy changed")
	}
}
