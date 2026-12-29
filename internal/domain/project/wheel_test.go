package project

import (
	"bytes"
	"encoding/json"
	"reflect"
	"testing"
)

func TestWheelScenesRoundTrip(t *testing.T) {
	doc := designFixture(t)
	doc.VideoProject = true
	c := &Timing{Effect: "Still", Phase: "In", Ease: "Linear", Seconds: .8, Speed: 1, Scale: 100, Keys: []ScaleKey{}}
	doc.Pages[0].Timing = c
	raw, err := json.Marshal(c)
	if err != nil || bytes.Contains(raw, []byte(`"wheel"`)) {
		t.Fatal("legacy timing changed")
	}
	for _, v := range []string{"ride", "unroll", "ratio", "turn", "gears", "loop", "slope", "area", "scatter", "spin", "orbit", "proof"} {
		start, span, seed := 0., 8., uint32(0)
		c.Wheel = Wheel{View: v, Radius: 30, Turns: .125, Start: &start, Span: &span, Seed: &seed, Accent: "#FFBB52"}
		raw, err = json.Marshal(doc)
		var restored Project
		if err != nil || json.Unmarshal(raw, &restored) != nil || restored.Validate() != nil || !reflect.DeepEqual(c.Wheel, restored.Pages[0].Timing.Wheel) {
			t.Fatalf("wheel diagram changed for %s", v)
		}
	}
	c.Wheel = Wheel{View: "ride", Radius: 10}
	if doc.Validate() != nil {
		t.Fatal("zero revolutions is a valid pose")
	}
	c.Stage = &Stage{Setting: "studio"}
	if doc.Validate() == nil {
		t.Fatal("wheel on an occupied stage")
	}
	c.Stage = nil
	c.Lesson = Lesson{"fractions", "ask", 1, 2}
	if doc.Validate() == nil {
		t.Fatal("cannot combine diagram types")
	}
	c.Lesson = Lesson{}
	c.Source = &VideoSource{Asset: "clip", Seconds: 100}
	if doc.Validate() == nil {
		t.Fatal("wheel hides footage")
	}
}

func TestWheelRejectsInvalidTiming(t *testing.T) {
	for _, w := range []string{
		`null`, `{}`, `{"radius":30,"view":"ride"}`, `{"radius":30,"view":"ride","turns":null}`,
		`{"view":"bad","radius":30,"turns":1}`, `{"view":"ride","radius":30.5,"turns":1}`,
		`{"view":"ride","radius":51,"turns":1}`, `{"view":"ride","radius":9,"turns":1}`,
		`{"view":"ride","radius":30,"turns":6.1}`, `{"view":"ride","radius":30,"turns":-1}`,
		`{"view":"ride","radius":30,"turns":1,"accent":"blue"}`,
		`{"view":"ride","radius":30,"turns":1,"seed":-2}`,
		`{"view":"ride","radius":30,"turns":1,"seed":null}`,
		`{"view":"ride","radius":30,"turns":1,"span":0}`,
		`{"view":"ride","radius":30,"turns":1,"span":1,"start":2}`,
		`{"view":"ride","radius":30,"turns":1,"other":1}`,
	} {
		var timing Timing
		if json.Unmarshal([]byte(`{"wheel":`+w+`}`), &timing) == nil {
			t.Fatalf("accepted invalid wheel %s", w)
		}
	}
}
