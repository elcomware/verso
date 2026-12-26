package plans

import "testing"

func TestOperatorMapping(t *testing.T) {
	env := map[string]string{
		"STUDIO_FREEMIUS_MINI_PLAN_IDS":     "1, 2",
		"STUDIO_FREEMIUS_MAX_PLAN_IDS":      "3",
		"STUDIO_FREEMIUS_ULTIMATE_PLAN_IDS": "4",
		"STUDIO_FREEMIUS_PRO_PLAN_IDS":      "5",
	}
	ids := FreemiusIDs(func(k string) string { return env[k] })
	mapping, err := ids.Mapping()
	if err != nil {
		t.Fatal(err)
	}
	for id, want := range map[string]Tier{"1": Mini, "2": Mini, "3": Max, "4": Ultimate, "5": LegacyPro} {
		if got := mapping[id]; got != want || !got.Paid() || got.CanPublish() != (want.Public() == Ultimate) {
			t.Errorf("plan %s mapped to %q", id, got)
		}
	}
	for _, tier := range []Tier{Free, "", "beta", mapping["6"]} {
		if tier.Paid() || tier.CanPublish() {
			t.Errorf("unverified access for %q", tier)
		}
	}
	for _, invalid := range []IDs{
		{}, {Mini: "0"}, {Mini: "1,"}, {Mini: "1, -2"}, {Max: "3.5"}, {Ultimate: "01"},
		{Mini: "1", Max: "1"}, {Mini: "1", LegacyPro: "1"}, {Max: "4", Ultimate: "4"},
	} {
		if _, err := invalid.Mapping(); err == nil {
			t.Errorf("accepted invalid mapping %#v", invalid)
		}
	}
}
