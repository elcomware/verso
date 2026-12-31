package projectsync

import (
	"encoding/json"
	"testing"
)

func TestTrackBalance(t *testing.T) {
	for _, tc := range []struct {
		raw   string
		valid bool
	}{
		{`{"approved":true}`, true},
		{`{"approved":true,"pan":0.75}`, true},
		{`{"approved":true,"pan":-1}`, true},
		{`{"approved":true,"pan":1.01}`, false},
		{`{"approved":true,"pan":-2}`, false},
	} {
		var mix AudioMix
		if err := json.Unmarshal([]byte(tc.raw), &mix); err != nil || mix.valid("voice") != tc.valid {
			t.Errorf("bad track validation: %s", tc.raw)
		}
	}
}
