package projectsync

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestGainCurveWire(t *testing.T) {
	var m AudioMix
	if err := json.Unmarshal([]byte(`{"approved":true,"gainCurve":[{"at":0,"gain":0.2},{"at":1,"gain":0}]}`), &m); err != nil || !m.valid("voice") {
		t.Fatalf("valid curve: %v", err)
	}
	raw, err := json.Marshal(m)
	if err != nil || !strings.Contains(string(raw), `"gainCurve":[{"at":0,"gain":0.2},{"at":1,"gain":0}]`) {
		t.Fatalf("curve lost: %s %v", raw, err)
	}
	legacy, _ := json.Marshal(AudioMix{Approved: true})
	if strings.Contains(string(legacy), "gainCurve") {
		t.Fatal("legacy bypass changed")
	}
	for _, v := range []string{`null`, `[]`, `[{"at":0,"gain":0},{"at":0,"gain":1}]`, `[{"at":1201,"gain":1}]`, `[{"at":0,"gain":1.1}]`, `[{"at":0,"gain":1,"extra":1}]`, `[{"at":0}]`} {
		var x AudioMix
		if err := json.Unmarshal([]byte(`{"approved":true,"gainCurve":`+v+`}`), &x); err == nil && x.valid("voice") {
			t.Fatalf("accepted %s", v)
		}
	}
}

func TestPanCurveWire(t *testing.T) {
	var m AudioMix
	if err := json.Unmarshal([]byte(`{"approved":true,"panCurve":[{"at":0,"pan":-1},{"at":1,"pan":1}]}`), &m); err != nil || !m.valid("voice") {
		t.Fatalf("pan curve rejected: %v", err)
	}
	raw, err := json.Marshal(m)
	if err != nil || !strings.Contains(string(raw), `"panCurve":[{"at":0,"pan":-1},{"at":1,"pan":1}]`) {
		t.Fatalf("missing pan automation %s %v", raw, err)
	}
	for _, v := range []string{`null`, `[]`, `[{"at":0,"pan":-2}]`, `[{"at":1,"pan":0},{"at":1,"pan":1}]`, `[{"at":0,"pan":null}]`, `[{"at":0,"pan":0,"extra":0}]`} {
		var x AudioMix
		if err := json.Unmarshal([]byte(`{"approved":true,"panCurve":`+v+`}`), &x); err == nil && x.valid("voice") {
			t.Fatalf("accepted invalid pan curve %s", v)
		}
	}
}
