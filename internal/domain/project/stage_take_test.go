package project

import (
	"encoding/json"
	"reflect"
	"testing"
)

func TestPresenterTakeRoundTrip(t *testing.T) {
	c := performer("Presenter")
	c.Look.Top, c.Look.Bottom, c.Look.Shoes, c.Look.Finish = "shirt", "slacks", "boots", "ink"
	offset, span, until := 3.0, 9.0, 7.6
	s := Stage{Setting: "studio", CastStyle: "body", PipModel: "maya", PipLook: c.Look, NoriModel: "hidden", Pip: "walk",
		Speaker: "pip", SpeechCurve: "02f35d0", SpeechArticulation: "0123456", TalkUntil: &until,
		TakeStart: &offset, TakeDuration: &span, VoiceStart: &offset}
	if !s.valid() {
		t.Fatal("valid body take rejected")
	}
	raw, err := json.Marshal(s)
	var saved Stage
	if err != nil || json.Unmarshal(raw, &saved) != nil || !reflect.DeepEqual(saved, s) || !saved.valid() {
		t.Fatal("lost body timing on save")
	}
	// A cut inside a held final pose starts past the end of the take.
	held := s
	held.TakeStart, held.TakeDuration = &span, &offset
	if !held.valid() {
		t.Fatal("held final pose rejected")
	}
	invalid, beyond := -1.0, 86401.0
	for _, bad := range []func(*Stage){
		func(q *Stage) { q.TakeDuration = nil },
		func(q *Stage) { q.TakeStart = &invalid },
		func(q *Stage) { q.TakeStart = &beyond },
		func(q *Stage) { q.VoiceStart = &invalid },
		func(q *Stage) { q.TalkUntil = nil },
		func(q *Stage) { q.SpeechArticulation = "0123457" },
		func(q *Stage) { q.SpeechArticulation = "012345c" },
		func(q *Stage) { q.PipLook = Look{}; q.CastStyle = "" },
	} {
		q := s
		bad(&q)
		if q.valid() {
			t.Errorf("accepted invalid take: %+v", q)
		}
	}
}
