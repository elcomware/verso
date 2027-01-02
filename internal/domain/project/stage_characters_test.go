package project

import (
	"encoding/json"
	"math"
	"reflect"
	"testing"
)

func TestStudioCastRoundTrip(t *testing.T) {
	for _, stage := range []Stage{
		{Setting: "studio", PipModel: "maya", PipMood: "happy", PipSkin: "deep", PipOutfit: "coral",
			NoriModel: "leo", NoriMood: "calm", NoriSkin: "warm", NoriOutfit: "navy", Speaker: "both", SpeechCurve: "03cf"},
		{Setting: "studio", PipModel: "leo", PipMood: "concerned", PipOutfit: "teal", NoriModel: "hidden"},
		{Setting: "workshop", Pip: "walk", Nori: "look", Speaker: "pip"},
		{Setting: "deck", PipModel: "robot", NoriModel: "maya", NoriMood: "auto", NoriSkin: "light", NoriOutfit: "gold"},
	} {
		b, err := json.Marshal(stage)
		if err != nil {
			t.Fatal(err)
		}
		var copy Stage
		if err := json.Unmarshal(b, &copy); err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(stage, copy) || !copy.valid() {
			t.Fatalf("Stage did not survive save: %s", b)
		}
	}
}

func TestStudioCharacterFieldValidation(t *testing.T) {
	for _, s := range []Stage{
		{PipModel: "not-registered"}, {NoriModel: "studio"},
		{PipMood: "deep"}, {NoriMood: "teal"},
		{PipSkin: "gold"}, {NoriSkin: "robot"},
		{PipOutfit: "maya"}, {NoriOutfit: "happy"},
	} {
		if s.valid() {
			t.Errorf("invalid character accepted: %+v", s)
		}
	}
}

func TestSpeechIntensityRoundTripAndBounds(t *testing.T) {
	for _, intensity := range []float64{0, .7, 1} {
		stage := Stage{Setting: "studio", Speaker: "pip", SpeechCurve: "03cf", SpeechIntensity: &intensity}
		data, err := json.Marshal(stage)
		if err != nil {
			t.Fatal(err)
		}
		var restored Stage
		if err := json.Unmarshal(data, &restored); err != nil || !restored.valid() || restored.SpeechIntensity == nil || *restored.SpeechIntensity != intensity {
			t.Fatalf("speech intensity did not persist: %s (%v)", data, err)
		}
	}
	for _, intensity := range []float64{-.01, 1.01, math.NaN(), math.Inf(1)} {
		if (&Stage{SpeechIntensity: &intensity}).valid() {
			t.Fatalf("invalid speech intensity %v accepted", intensity)
		}
	}
	data, _ := json.Marshal(Stage{})
	if string(data) != "{}" {
		t.Fatalf("legacy stage changed: %s", data)
	}
}

func TestActorActionSpeedRoundTripAndBounds(t *testing.T) {
	a, b := .75, 1.5
	stage := Stage{PipActionSpeed: &a, NoriActionSpeed: &b, Speaker: "pip"}
	data, err := json.Marshal(stage)
	if err != nil {
		t.Fatal(err)
	}
	var restored Stage
	if err := json.Unmarshal(data, &restored); err != nil || !restored.valid() || restored.PipActionSpeed == nil || *restored.PipActionSpeed != a || restored.NoriActionSpeed == nil || *restored.NoriActionSpeed != b {
		t.Fatalf("action speed not retained: %s %v", data, err)
	}
	for _, n := range []float64{.74, 1.51, math.NaN(), math.Inf(1)} {
		if (&Stage{PipActionSpeed: &n}).valid() || (&Stage{NoriActionSpeed: &n}).valid() {
			t.Fatal("invalid action speed accepted", n)
		}
	}
	if err := json.Unmarshal([]byte(`{"speaker":"pip"}`), new(Stage)); err != nil {
		t.Fatal(err)
	}
}

func TestGroundedActorPlacement(t *testing.T) {
	x, z := .6, -1.25
	stage := Stage{Setting: "studio", PipModel: "maya", NoriModel: "leo", PipX: &x, PipZ: &z}
	data, err := json.Marshal(stage)
	var restored Stage
	if err != nil || json.Unmarshal(data, &restored) != nil || !restored.valid() || restored.PipX == nil || *restored.PipX != x || restored.PipZ == nil || *restored.PipZ != z || restored.NoriX != nil {
		t.Fatal("placement wire roundtrip")
	}
	for _, v := range []float64{-1.26, 1.26} {
		if (&Stage{PipX: &v}).valid() || (&Stage{NoriZ: &v}).valid() {
			t.Fatal("out of bounds placement accepted", v)
		}
	}
}
