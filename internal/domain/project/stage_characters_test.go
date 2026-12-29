package project

import (
	"encoding/json"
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
