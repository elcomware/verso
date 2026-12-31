package project

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestModelOverlay(t *testing.T) {
	m := Model3D{Version: 1, Asset: strings.Repeat("a", 64), Size: 80, Clip: -1, Offset: 2}
	cut := Timing{Effect: "Still", Phase: "In", Ease: "Linear", Seconds: 1, Scale: 100, Speed: 1, Keys: []ScaleKey{}, Model: &m}
	data, _ := json.Marshal(cut)
	var copy Timing
	if json.Unmarshal(data, &copy) != nil || !validTiming(&copy, 3) || *copy.Model != m {
		t.Fatal(string(data))
	}
	m.Pitch = 91
	if validTiming(&cut, 3) {
		t.Fatal("invalid camera")
	}
}

func TestPoseKeyRoundTrip(t *testing.T) {
	m := ObjectMotion{Poses: []PoseKey{{Scale: 1, Opacity: 1}, {MS: 1500, Scale: 2, X: 20, Y: -10, Angle: 180}}}
	data, err := json.Marshal(m)
	var copy ObjectMotion
	if err != nil || json.Unmarshal(data, &copy) != nil || !copy.valid("box") || copy.Poses[1] != m.Poses[1] {
		t.Fatal(string(data))
	}
	copy.Poses[1].MS = 0
	if copy.valid("box") {
		t.Fatal("duplicate keys")
	}
}
func TestRejectPartialAnimationData(t *testing.T) {
	for _, data := range []string{`{"ms":0,"x":1,"y":2,"scale":1,"angle":0}`, `{"ms":0,"x":1,"y":2,"scale":1,"angle":0,"opacity":null}`} {
		if json.Unmarshal([]byte(data), new(PoseKey)) == nil {
			t.Fatal(data)
		}
	}
	if json.Unmarshal([]byte(`{"version":1,"size":84}`), new(Model3D)) == nil {
		t.Fatal("partial model")
	}
}
