package project

import (
	"bytes"
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func performer(name string) Character {
	return Character{
		Look: Look{Name: name, Hair: "curls", HairColor: "chestnut", Eyes: "almond", Brows: "soft", Nose: "broad", Mouth: "smile", Top: "dress", Bottom: "shorts", Shoes: "flats"},
		Skin: "deep", Outfit: "teal", Model: "maya",
	}
}

func TestCharacterLibraryRoundTrip(t *testing.T) {
	doc := designFixture(t)
	doc.VideoProject = true
	cut := &Timing{Effect: "Still", Phase: "In", Ease: "Linear", Seconds: .8, Scale: 100, Speed: 1, Keys: []ScaleKey{}, Stage: &Stage{Setting: "studio", PipModel: "maya", NoriModel: "leo"}}
	doc.Pages[0].Timing = cut
	raw, err := json.Marshal(doc)
	if err != nil || bytes.Contains(raw, []byte(`"characters"`)) || bytes.Contains(raw, []byte(`"pipLook"`)) || bytes.Contains(raw, []byte(`"noriLook"`)) || bytes.Contains(raw, []byte(`"castStyle"`)) {
		t.Fatal("old stages must not gain props")
	}

	a, b := performer("Adjoa"), performer("Théo ✨")
	a.Look.Earrings = "gold"
	b.Model, b.Skin, b.Outfit = "leo", "warm", "gold"
	b.Look.Hair, b.Look.Top, b.Look.Shoes = "shaved", "hoodie", "trainers"
	doc.Characters = Characters{a, b}
	cut.Stage.PipLook, cut.Stage.NoriLook = a.Look, b.Look
	// Later edits to the saved character must not restyle an existing scene.
	doc.Characters[0].Look.Hair = "bob"
	for _, setting := range []string{"studio", "illustrated"} {
		cut.Stage.Setting = setting
		if err := doc.Validate(); err != nil {
			t.Fatal(err)
		}
		raw, err = json.Marshal(doc)
		if err != nil {
			t.Fatal(err)
		}
		var copy Project
		if err = json.Unmarshal(raw, &copy); err != nil {
			t.Fatal(err)
		}
		if copy.Validate() != nil || !reflect.DeepEqual(copy, doc) {
			t.Fatalf("lost a character or stage in %s", setting)
		}
		copy.Characters = nil
		if copy.Validate() != nil || copy.Pages[0].Timing.Stage.PipLook != a.Look {
			t.Fatal("a saved scene must render independently of the library")
		}
	}
}

func TestPresenterStyle(t *testing.T) {
	for edition, model := range map[string]string{"ada": "maya", "eli": "leo"} {
		c := performer("Teacher")
		c.Model, c.Look.Edition = model, edition
		c.Look.Top, c.Look.Bottom, c.Look.Shoes = "hoodie", "jeans", "boots"
		for _, setting := range []string{"studio", "illustrated"} {
			for _, style := range []string{"", "illustration", "body"} {
				s := Stage{Setting: setting, CastStyle: style, PipModel: model, PipLook: c.Look,
					NoriModel: "hidden", Camera: "wide", Move: "still", Speaker: "pip", SpeechCurve: "09a", SpeechShape: "0b7"}
				for _, action := range []string{"walk", "turn", "idle", "point", "wave", "look", "reach", "fix", "approach", "depart", "roundTrip"} {
					s.Pip = action
					depthWalk := action == "approach" || action == "depart" || action == "roundTrip"
					want := action == "idle" || action == "point" || action == "wave" || action == "look" ||
						style == "body" && (action == "turn" || action == "walk" || depthWalk) ||
						style != "body" && action == "reach"
					raw, err := json.Marshal(s)
					var roundTrip Stage
					if err != nil || json.Unmarshal(raw, &roundTrip) != nil || s != roundTrip || roundTrip.valid() != want {
						t.Fatalf("unexpected stage after round trip %s %s %s %s", edition, setting, style, action)
					}
				}
				s.Pip, s.CastStyle = "idle", "unknown"
				if s.valid() {
					t.Fatal("accepted an unknown presenter style")
				}
			}
		}
	}
	for _, bad := range []Stage{{CastStyle: "body"}, {CastStyle: "illustration"}, {Pip: "turn"}, {Nori: "turn"},
		{Pip: "approach"}, {Nori: "depart"}, {Pip: "roundTrip"}} {
		if bad.valid() {
			t.Fatal("presenter controls leaked into a Classic scene")
		}
	}
}

func TestCharacterLimits(t *testing.T) {
	doc := designFixture(t)
	for i := 0; i < 48; i++ {
		doc.Characters = append(doc.Characters, performer(fmt.Sprintf("Actor %d", i)))
	}
	doc.Characters[0].Look.Name = strings.Repeat("🌙", 42)
	if err := doc.Validate(); err != nil {
		t.Fatal(err)
	}
	doc.Characters = append(doc.Characters, performer("Extra"))
	if doc.Validate() == nil {
		t.Fatal("accepted a 49th character")
	}
	doc.Characters = Characters{performer("Élia"), performer("élia")}
	if doc.Validate() == nil {
		t.Fatal("accepted duplicate names")
	}
	for _, name := range []string{"", " ", " Lea", "Lea ", "Lea\u00a0", "\ufeffLea", "É\nlia", "Lee\u0080Jay", strings.Repeat("🌙", 43)} {
		doc.Characters = Characters{performer(name)}
		if doc.Validate() == nil {
			t.Errorf("accepted name %q", name)
		}
	}
}

func TestSoloPresenters(t *testing.T) {
	for edition, model := range map[string]string{"ada": "maya", "eli": "leo"} {
		c := performer("Studio teacher")
		c.Model, c.Look.Edition = model, edition
		c.Look.Top, c.Look.Bottom, c.Look.Shoes = "hoodie", "jeans", "boots"
		s := Stage{Setting: "studio", PipModel: model, PipLook: c.Look, NoriModel: "hidden", Camera: "pair",
			Move: "dolly", Pip: "point", Speaker: "pip", SpeechCurve: "0f55a0"}
		data, err := json.Marshal(s)
		var copy Stage
		if err != nil || json.Unmarshal(data, &copy) != nil || !copy.valid() || copy != s || !c.valid() {
			t.Errorf("lost the %s presenter on reload", edition)
		}
		s.Setting = "illustrated"
		for _, action := range []string{"wave", "look", "reach", "idle"} {
			s.Pip = action
			if !s.valid() {
				t.Errorf("rejected %s in %s", action, edition)
			}
		}
		for _, change := range []func(*Stage){
			func(v *Stage) { v.PipLook.Edition = "future" },
			func(v *Stage) { v.PipLook.Earrings = "gold" },
			func(v *Stage) { v.PipLook.Hair = "bun" },
			func(v *Stage) { v.PipLook.Top = "dress" },
			func(v *Stage) { v.PipLook.Bottom = "shorts" },
			func(v *Stage) { v.PipLook.Shoes = "flats" },
			func(v *Stage) { v.PipModel = "hidden" },
			func(v *Stage) { v.NoriLook = c.Look },
			func(v *Stage) { v.NoriModel = "maya" },
			func(v *Stage) { v.Speaker = "both" },
			func(v *Stage) { v.Setting = "workshop" },
			func(v *Stage) { v.Camera = "nori" },
			func(v *Stage) { v.Move = "orbit" },
			func(v *Stage) { v.Pip = "walk" },
		} {
			bad := s
			change(&bad)
			if bad.valid() {
				t.Errorf("accepted unsupported presenter setup: %+v", bad)
			}
		}
	}
}
func TestRejectInvalidCharacterData(t *testing.T) {
	for _, change := range []func(*Character){
		func(c *Character) { c.Model = "robot" },
		func(c *Character) { c.Skin = "gold" },
		func(c *Character) { c.Outfit = "warm" },
		func(c *Character) { c.Look.Hair = "" },
		func(c *Character) { c.Look.HairColor = "teal" },
		func(c *Character) { c.Look.Eyes = "calm" },
		func(c *Character) { c.Look.Brows = "wide" },
		func(c *Character) { c.Look.Nose = "soft" },
		func(c *Character) { c.Look.Mouth = "long" },
		func(c *Character) { c.Look.Top = "jeans" },
		func(c *Character) { c.Look.Bottom = "shirt" },
		func(c *Character) { c.Look.Shoes = "boots!" },
	} {
		c := performer("Eli")
		change(&c)
		if c.valid() {
			t.Errorf("accepted malformed character: %+v", c)
		}
		if !c.Look.valid() {
			for _, s := range []Stage{{PipLook: c.Look}, {NoriLook: c.Look}} {
				if s.valid() {
					t.Errorf("accepted malformed stage: %+v", s)
				}
			}
		}
	}
	good, _ := json.Marshal(performer("Eli"))
	for _, bad := range []string{
		`{"characters":null}`, `{"characters":[null]}`, `{"characters":{}}`,
		`{"characters":[` + strings.Replace(string(good), `"look":`, `"look":{},"other":`, 1) + `]}`,
		`{"characters":[` + strings.Replace(string(good), `"name":`, `"Name":`, 1) + `]}`,
	} {
		var doc Project
		if json.Unmarshal([]byte(bad), &doc) == nil {
			t.Errorf("accepted invalid library %s", bad)
		}
	}
	for _, bad := range []string{`{"pipLook":null}`, `{"noriLook":[]}`, `{"pipLook":{}}`, `{"noriLook":{"name":"Eli"}}`} {
		var scene Stage
		if json.Unmarshal([]byte(bad), &scene) == nil {
			t.Errorf("accepted invalid look: %s", bad)
		}
	}
}

func TestSpeechShape(t *testing.T) {
	for _, s := range []Stage{{SpeechCurve: "bf29"}, {SpeechCurve: "bf29", SpeechShape: "92ef"}} {
		if !s.valid() {
			t.Fatal("lost voice data", s)
		}
	}
	for _, s := range []Stage{{SpeechShape: "29"}, {SpeechShape: "b3", SpeechCurve: "fff"}, {SpeechShape: "bx", SpeechCurve: "ff"}} {
		if s.valid() {
			t.Fatal("accepted invalid mouth shape", s)
		}
	}
}

func TestIndependentCharacterFinishes(t *testing.T) {
	for _, finish := range []string{"ink", "portrait"} {
		for _, model := range []string{"maya", "leo"} {
			c := performer("Teacher")
			c.Model = model
			c.Look.Top, c.Look.Bottom, c.Look.Shoes = "shirt", "slacks", "boots"
			c.Look.Finish, c.Look.Profile, c.Look.FacialHair, c.Look.Accessory = finish, "soft", "stubble", "glasses"
			s := Stage{Setting: "illustrated", PipModel: model, PipLook: c.Look, CastStyle: "body", NoriModel: "hidden", Pip: "turn", Camera: "wide", Speaker: "pip", SpeechCurve: "af089", SpeechShape: "bdd33", SpeechArticulation: "23054", Backdrop: "loft"}
			var saved Stage
			b, err := json.Marshal(s)
			if err != nil || json.Unmarshal(b, &saved) != nil || s != saved || !saved.valid() || !c.valid() {
				t.Fatalf("custom performance did not survive a round trip %s/%s", finish, model)
			}
			for _, mutate := range []func(*Stage){
				func(v *Stage) { v.PipLook.Edition = "ada" },
				func(v *Stage) { v.PipLook.Finish = "unknown" },
				func(v *Stage) { v.PipLook.Profile = "other" },
				func(v *Stage) { v.PipLook.FacialHair = "other" },
				func(v *Stage) { v.PipLook.Accessory = "other" },
				func(v *Stage) { v.PipLook.Finish = "" },
				func(v *Stage) { v.Backdrop = "unsupported" },
				func(v *Stage) { v.SpeechArticulation = "32" },
				func(v *Stage) { v.SpeechArticulation = "abc04" },
				func(v *Stage) { v.CastStyle = "illustration" },
			} {
				broken := s
				mutate(&broken)
				if broken.valid() {
					t.Fatalf("accepted invalid performance %+v", broken)
				}
			}
		}
	}
}
