package gateways

import (
	"encoding/json"
	"errors"

	"github.com/elcomware/verso/internal/domain/plans"
)

const PublicPriceEnvironment = "STUDIO_PUBLIC_PRICES"

// PublicPrice is the entire public price contract. Do not derive it from
// private pricing drafts, test listings, licence checks or provider settings.
type PublicPrice struct {
	Currency    string `json:"currency"`
	AnnualMinor int64  `json:"annualMinor"`
}

// PublicPrices loads optional, explicitly published annual totals. Reject
// the whole file on an invalid entry so no partial catalogue is advertised.
func PublicPrices(path string) (map[plans.Tier]PublicPrice, error) {
	if path == "" {
		return nil, nil
	}
	prices := make(map[plans.Tier]PublicPrice)
	ok := readFile(path, func(d *json.Decoder, key string) bool {
		tier := plans.Tier(key)
		if !tier.Paid() || tier.Public() != tier {
			return false
		}
		var p PublicPrice
		valid := object(d, func(field string) bool {
			switch field {
			case "currency":
				return d.Decode(&p.Currency) == nil
			case "annualMinor":
				return d.Decode(&p.AnnualMinor) == nil
			}
			return false
		})
		if !valid || p.AnnualMinor < 1 || p.AnnualMinor > 9007199254740991 {
			return false
		}
		switch p.Currency {
		case "USD", "EUR", "GBP":
			prices[tier] = p
			return true
		}
		return false
	})
	if !ok {
		return nil, errors.New("check STUDIO_PUBLIC_PRICES: use one annual total in USD, EUR or GBP for each published paid plan")
	}
	return prices, nil
}
