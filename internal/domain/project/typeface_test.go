package project

import (
	"strings"
	"testing"
)

func TestWorkspaceTypefaces(t *testing.T) {
	id := "StudioFont_" + strings.Repeat("a", 32)
	for _, name := range []string{"Mono", "Manrope", "Fraunces", "Caveat", "PlayfairDisplay", "SpaceGrotesk", "CinzelDecorative", "GreatVibes", "Parisienne", "Prata", "Marcellus", "DMSerifDisplay", "BebasNeue", "Unbounded", "BricolageGrotesque", id} {
		doc := designFixture(t)
		title := &doc.Pages[0].Layers[1]
		title.Face = name
		title.Runs["fr"][0].Typeface = name
		if err := doc.Validate(); err != nil {
			t.Fatalf("font %s rejected: %v", name, err)
		}
	}
	for _, name := range []string{"Inter, Arial", "url(font)", "StudioFont_", id + "0", id + "\n", "constructor"} {
		doc := designFixture(t)
		title := &doc.Pages[0].Layers[1]
		title.Runs["fr"][0].Typeface = name
		if ValidTypeface(name) || doc.Validate() == nil {
			t.Errorf("unexpected typeface allowed %q", name)
		}
	}
}
