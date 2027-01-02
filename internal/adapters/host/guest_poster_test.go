package host

import (
	"github.com/elcomware/verso/internal/domain/project"
	"testing"
)

func TestGuestPosterGuardRejectsUnportableAndPrivateContent(t *testing.T) {
	base := func() project.Project {
		return project.Project{ID: "card", Name: "Garden hours", ContentType: "poster", Pages: []project.Page{{ID: "p1", Brand: &project.Brand{Font: "Inter"}}}}
	}
	if !selfContainedGuestPoster(base()) {
		t.Fatal("plain editable poster refused")
	}
	for name, change := range map[string]func(*project.Project){
		"owner restricted": func(p *project.Project) { p.OwnerRestricted = true },
		"private edition":  func(p *project.Project) { p.Pages[0].Edition = "account-brand" },
		"source originals": func(p *project.Project) { p.ImageSources = []project.ImageSource{{}} },
		"imported font":    func(p *project.Project) { p.Pages[0].Brand.Font = "StudioFont_abc" },
		"photo":            func(p *project.Project) { p.Pages[0].Picture = "embedded" },
		"media timing":     func(p *project.Project) { p.Pages[0].Timing = &project.Timing{} },
		"different format": func(p *project.Project) { p.ContentType = "video" },
	} {
		t.Run(name, func(t *testing.T) {
			p := base()
			change(&p)
			if selfContainedGuestPoster(p) {
				t.Fatal("unsupported copy accepted")
			}
		})
	}
}
