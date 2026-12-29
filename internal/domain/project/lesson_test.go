package project

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestPortableLessons(t *testing.T) {
	p := designFixture(t)
	p.VideoProject = true
	cut := &Timing{Effect: "Still", Phase: "In", Ease: "Linear", Seconds: .8, Speed: 1, Scale: 100, Keys: []ScaleKey{}}
	p.Pages[0].Timing = cut
	b, err := json.Marshal(p)
	if err != nil || bytes.Contains(b, []byte(`"lesson"`)) || p.Validate() != nil {
		t.Fatal("ordinary scenes must retain their original schema")
	}
	for _, step := range []string{"ask", "show", "check"} {
		for _, l := range []Lesson{
			{"fractions", step, 1, 2}, {"fractions", step, 10, 10},
			{"pendulum", step, 20, 0}, {"pendulum", step, 180, 0},
			{"market", step, 1, 10}, {"market", step, 9, 10},
			{"tissue", step, 3, 0}, {"tissue", step, 8, 0},
		} {
			cut.Lesson = l
			raw, err := json.Marshal(p)
			var backup Project
			if err != nil || json.Unmarshal(raw, &backup) != nil || backup.Validate() != nil || backup.Pages[0].Timing.Lesson != l {
				t.Fatalf("lost lesson parameters on save: %+v", l)
			}
		}
	}
	for _, l := range []Lesson{
		{"other", "ask", 3, 4}, {"fractions", "unknown", 1, 2}, {"fractions", "ask", 1, 1},
		{"fractions", "check", 0, 3}, {"fractions", "show", 3, 2}, {"fractions", "check", 2, 11},
		{"pendulum", "ask", 19, 0}, {"pendulum", "ask", 181, 0}, {"pendulum", "ask", 20, 1},
		{"market", "show", 0, 10}, {"market", "show", 10, 10}, {"market", "show", 4, 11},
		{"tissue", "ask", 2, 0}, {"tissue", "ask", 9, 0}, {"tissue", "ask", 3, 1},
	} {
		cut.Lesson = l
		if p.Validate() == nil {
			t.Fatalf("invalid lesson accepted: %+v", l)
		}
	}
	cut.Lesson = Lesson{"market", "ask", 5, 10}
	cut.Stage = &Stage{Setting: "studio"}
	if p.Validate() == nil {
		t.Fatal("lesson with a stage")
	}
	cut.Stage = nil
	cut.Source = &VideoSource{Asset: "movie", Seconds: 5}
	if p.Validate() == nil {
		t.Fatal("lesson with a video source")
	}
}

func TestRejectMalformedLessonJSON(t *testing.T) {
	for _, item := range []string{
		`null`, `[]`, `{}`,
		`{"topic":"tissue","step":"show","value":4}`,
		`{"topic":"tissue","step":"show","value":4,"total":null}`,
		`{"topic":"tissue","step":"show","value":4.5,"total":0}`,
		`{"topic":"tissue","step":"show","value":"4","total":0}`,
		`{"topic":"tissue","step":"show","value":4,"total":0,"extra":0}`,
		`{"topic":"tissue","step":"show","value":4,"Total":0}`,
	} {
		var cut Timing
		if json.Unmarshal([]byte(`{"lesson":`+item+`}`), &cut) == nil {
			t.Fatalf("invalid lesson accepted: %s", item)
		}
	}
}
