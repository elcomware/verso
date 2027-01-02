package generation

import (
	"reflect"
	"strings"
	"testing"
)

func TestFiveSpeechDirectionFamilies(t *testing.T) {
	groups := map[string]string{
		"reaction":   "giggles|chuckles|laughs|laughs softly|snickers|cackles|wheezes|sighs|sighs heavily|gasps|inhales sharply|exhales|pants|yawns|sobs|cries|sniffs|whimpers|groans|moans|clears throat|coughs|gulps|swallows|tsks|scoffs|hums|smacks lips",
		"projection": "whispers|murmurs|mumbles|under breath|softly|quietly|shouts|yells|screams|bellows|loudly|booming",
		"emotion":    "happily|excitedly|cheerfully|warmly|fondly|enthusiastically|playfully|sadly|angrily|furiously|bitterly|grumpily|coldly|fearfully|nervously|panicked|tearfully|desperately|pleadingly|solemnly|dramatically|ominously",
		"delivery":   "sarcastically|ironically|dryly|deadpan|teasingly|smugly|mockingly|hesitantly|uncertainly|curiously|thoughtfully|skeptically|confused|seriously|firmly|urgently|commandingly|sternly|matter-of-factly",
		"pacing":     "quickly|rushed|frantically|slowly|deliberately|drawls|pause|short pause|long pause|beat|stammers|stutters|trails off",
	}
	for group, tags := range groups {
		for _, tag := range strings.Split(tags, "|") {
			d, ok := directionFor(tag)
			if !ok || d.Group != group {
				t.Errorf("missing %s %s", group, tag)
			}
		}
	}
	// Alias timing is deterministic on all engines. Unsupported acting must not be spoken.
	if got, err := prepareExpression("Here.[short pause] Next.[beat] Done.[long pause]", false); err != nil || got != "Here.[pause 0.4s] Next.[pause 0.25s] Done.[pause 1.2s]" {
		t.Fatalf("pause compilation %q %v", got, err)
	}
	for _, tag := range []string{"warmly", "smacks lips", "shouts", "stammers", "sarcastically"} {
		if _, err := prepareExpression("["+tag+"] Article.", false); err == nil {
			t.Fatalf("plain voice accepted %s", tag)
		}
	}
}
func TestDirectedTranscriptSeparatesEventsAndStyle(t *testing.T) {
	text := "The old owl was gentle. [sarcastically] Not the scary kind. [giggles] [whispers] Even the birds stopped to listen."
	got, err := speechTurns(text, "gemini")
	want := []directedTurn{
		{Text: "The old owl was gentle."},
		{Text: "Not the scary kind. <giggle>", Style: "sarcastic"},
		{Text: "Even the birds stopped to listen.", Style: "whispering"},
	}
	if err != nil || !reflect.DeepEqual(got, want) {
		t.Fatalf("turns %#v; err %v", got, err)
	}
	if _, err = speechTurns("[smacks lips] A word.", "gemini"); err == nil {
		t.Fatal("undocumented event accepted")
	}
	if _, err = speechTurns("[giggles] A word.", "qwen"); err == nil {
		t.Fatal("unverified Qwen vocalization accepted")
	}
	got, err = speechTurns("[slowly] Nous avançons. [warmly] Bienvenue.", "qwen")
	if err != nil || len(got) != 2 || got[0].Text != "Nous avançons." || got[0].Style != "speaking slowly" || got[1].Style != "warmly" {
		t.Fatalf("Qwen %#v %v", got, err)
	}
}
