package project

import (
	"encoding/json"
	"testing"
)

func TestPrototypePersistence(t *testing.T) {
	p := designFixture(t)
	p.ContentType = "mockup"
	p.Mockup = &Prototype{Preset: "website", Start: "intro"}
	zero := 0
	p.Pages[0].Frame = &Frame{Name: "Accueil", Layout: "grid", Gap: &zero}
	p.Pages[0].Layers[1].Interaction = &Interaction{Target: "next", Alt: "Continuer", Pin: "right", Hover: "dim"}
	for _, preset := range []string{"website", "mobile", "desktop", "free"} {
		p.Mockup.Preset = preset
		data, err := json.Marshal(p)
		if err != nil {
			t.Fatal(err)
		}
		var copy Project
		if err = json.Unmarshal(data, &copy); err != nil || copy.Category() != "mockup" || copy.Validate() != nil ||
			copy.Mockup.Preset != preset || *copy.Pages[0].Frame.Gap != 0 || copy.Pages[0].Layers[1].Interaction.Target != "next" {
			t.Fatal("lost editable prototype", preset, err)
		}
	}
	for _, mutate := range []func(*Project){
		func(p *Project) { p.Mockup = nil },
		func(p *Project) { p.Mockup.Preset = "web" },
		func(p *Project) { p.ContentType = "poster" },
		func(p *Project) { p.VideoProject = true },
		func(p *Project) { p.Pages[0].Frame.Layout = "columns" },
		func(p *Project) { p.Pages[0].Layers[1].Interaction.Target = "https://example.org" },
	} {
		data, _ := json.Marshal(p)
		var copy Project
		if err := json.Unmarshal(data, &copy); err != nil {
			t.Fatal(err)
		}
		mutate(&copy)
		if copy.Validate() == nil {
			t.Error("invalid prototype accepted")
		}
	}
}
