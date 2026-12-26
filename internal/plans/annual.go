package plans

import (
	"fmt"
	"regexp"
	"strings"
)

// Listing is the customer-facing part of a private test configuration.
// Neither API credentials nor operator-supplied URLs are part of the contract.
type Listing struct {
	Offer
	ContentsFR string `json:"contentsFr"`
	UsesFR     string `json:"usesFr"`
	RefundFR   string `json:"refundFr"`
	Channel    string `json:"channel"`
	Contents   string `json:"contents"`
	Uses       string `json:"uses"`
	Refund     string `json:"refund"`
	URL        string `json:"url"`
}

var sandboxQuery = regexp.MustCompile(`^sandbox=[a-f0-9]{32}&s_ctx_ts=[1-9][0-9]{0,18}$`)

func (l Listing) Base() string {
	return fmt.Sprintf("https://checkout.freemius.com/product/%d/plan/%d/currency/%s/?billing_cycle=12&", l.Product, l.Plan, strings.ToLower(l.Currency))
}

func (l Listing) Valid(key string) bool {
	p := Default()
	p.Offers[key] = l.Offer
	if p.Validate() != nil {
		return false
	}
	switch l.Channel {
	case "Web", "linux", "windows", "darwin":
	default:
		return false
	}
	switch l.Currency {
	case "USD", "EUR", "GBP":
	default:
		return false
	}
	for _, term := range []string{l.Contents, l.Uses, l.Refund, l.ContentsFR, l.UsesFR, l.RefundFR} {
		if strings.TrimSpace(term) == "" || len(term) > 600 {
			return false
		}
	}
	tail, ok := strings.CutPrefix(l.URL, l.Base())
	return ok && sandboxQuery.MatchString(tail)
}
