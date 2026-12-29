package project

import "testing"

func TestIllustratedStageNeedsVisiblePerformer(t *testing.T) {
	valid := Stage{Setting: "illustrated", PipModel: "maya", NoriModel: "hidden", Camera: "pip"}
	if !valid.valid() {
		t.Fatal("illustrated solo was rejected")
	}
	for _, v := range []Stage{
		{Setting: "illustrated"},
		{Setting: "illustrated", PipModel: "robot", NoriModel: "leo"},
		{Setting: "illustrated", PipModel: "maya", Camera: "nori"},
		{Setting: "illustrated", PipModel: "maya", Camera: "lantern"},
		{Setting: "illustrated", PipModel: "maya", Pip: "hide"},
	} {
		if v.valid() {
			t.Errorf("invalid illustrated cast accepted: %+v", v)
		}
	}
}
