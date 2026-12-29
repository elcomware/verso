package plans

import (
	"fmt"
	"regexp"
	"strings"
)

// Listing is the customer-facing part of a private test configuration.
// Neither API credentials nor operator-supplied URLs are part of the contract.
type Listing struct {
	Release *PackRelease `json:"release,omitempty"`
	Devices int          `json:"devices,omitempty"`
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
	quantity := ""
	if l.Devices > 0 {
		quantity = fmt.Sprintf("licenses/%d/", l.Devices)
	}
	return fmt.Sprintf("https://checkout.freemius.com/product/%d/plan/%d/%scurrency/%s/?billing_cycle=12&", l.Product, l.Plan, quantity, strings.ToLower(l.Currency))
}

// DirectChannel excludes mobile stores and unknown distribution channels.
func DirectChannel(channel string) bool {
	switch channel {
	case "Web", "linux", "windows", "darwin":
		return true
	}
	return false
}

func (l Listing) Valid(key string) bool {
	p := Default()
	p.Offers[key] = l.Offer
	pack := strings.HasPrefix(key, "pack.")
	if l.Release != nil && (!pack || !l.Release.Valid()) {
		return false
	}
	if p.Validate() != nil || (pack && l.Devices != 0) || (!pack && (l.Devices < 1 || l.Devices > 1000)) {
		return false
	}
	if !DirectChannel(l.Channel) {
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
