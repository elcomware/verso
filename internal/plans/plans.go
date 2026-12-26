// Package plans maps verified provider plans to Studio access on every host.
package plans

import (
	"errors"
	"strconv"
	"strings"
)

type Tier string

const (
	Free     Tier = "free"
	Mini     Tier = "mini"
	Max      Tier = "max"
	Ultimate Tier = "ultimate"

	// Older installations recognise only "pro" as paid. Preserve that wire
	// value for legacy plan IDs and all of their existing privileges.
	LegacyPro Tier = "pro"
)

func (t Tier) Paid() bool {
	return t == Mini || t == Max || t == Ultimate || t == LegacyPro
}

func (t Tier) CanPublish() bool { return t == Ultimate || t == LegacyPro }

// Public translates legacy names for display and checkout.
func (t Tier) Public() Tier {
	if t == LegacyPro {
		return Ultimate
	}
	return t
}

// IDs are operator-provided lists. The editor cannot select its own tier.
type IDs struct {
	Mini, Max, Ultimate, LegacyPro string
}

func FreemiusIDs(getenv func(string) string) IDs {
	return IDs{
		Mini:      getenv("STUDIO_FREEMIUS_MINI_PLAN_IDS"),
		Max:       getenv("STUDIO_FREEMIUS_MAX_PLAN_IDS"),
		Ultimate:  getenv("STUDIO_FREEMIUS_ULTIMATE_PLAN_IDS"),
		LegacyPro: getenv("STUDIO_FREEMIUS_PRO_PLAN_IDS"),
	}
}

// Mapping accepts multiple IDs per tier for monthly, yearly or retired
// products. A single ID must never grant two different tiers.
func (ids IDs) Mapping() (map[string]Tier, error) {
	tiers := make(map[string]Tier)
	for tier, list := range map[Tier]string{Mini: ids.Mini, Max: ids.Max, Ultimate: ids.Ultimate, LegacyPro: ids.LegacyPro} {
		if list == "" {
			continue
		}
		for part := range strings.SplitSeq(list, ",") {
			part = strings.TrimSpace(part)
			id, err := strconv.ParseInt(part, 10, 64)
			if err != nil || id <= 0 || strconv.FormatInt(id, 10) != part {
				return nil, errors.New("use comma-separated positive Freemius plan IDs")
			}
			if existing, ok := tiers[part]; ok && existing != tier {
				return nil, errors.New("assign each Freemius plan ID to only one tier")
			}
			tiers[part] = tier
		}
	}
	if len(tiers) == 0 {
		return nil, errors.New("configure at least one paid Freemius plan")
	}
	return tiers, nil
}
