package freemius

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"
)

type offer struct {
	terms
	Channels []string `json:"channels"`
	Product  int64    `json:"product"`
	Plan     int64    `json:"plan"`
}
type terms struct {
	Name      string `json:"name"`
	Version   string `json:"version"`
	Price     string `json:"price"`
	Contents  string `json:"contents"`
	Uses      string `json:"uses"`
	Ownership string `json:"ownership"`
	Refund    string `json:"refund"`
	Delivery  string `json:"delivery"`
}

func (o offer) approved(channel string) bool {
	switch channel {
	case "Web", "linux", "darwin", "windows":
	default:
		return false
	}
	for _, t := range []string{o.Version, o.Price, o.Contents, o.Uses, o.Ownership, o.Refund, o.Delivery} {
		if strings.TrimSpace(t) == "" || utf8.RuneCountInString(t) > 800 {
			return false
		}
	}
	for _, approved := range o.Channels {
		if approved == channel {
			return true
		}
	}
	return false
}

type listing struct {
	terms
	URL string `json:"url"`
}

// MountCatalog only exposes operator-specified product IDs on direct builds.
// Pack files never supply checkout links, account data or prices.
func MountCatalog(mux *http.ServeMux, raw, channel string) error {
	list := []listing{}
	if allowCheckout && strings.TrimSpace(raw) != "" {
		var offers []offer
		invalid := errors.New("check STUDIO_FREEMIUS_PACKS names and positive numeric product and plan IDs")
		d := json.NewDecoder(strings.NewReader(raw))
		d.DisallowUnknownFields()
		if len(raw) > 131072 || d.Decode(&offers) != nil || d.Decode(new(any)) != io.EOF || len(offers) > 50 {
			return invalid
		}
		seen := map[string]bool{}
		products := map[[2]int64]bool{}
		for _, o := range offers {
			name := strings.TrimSpace(o.Name)
			if o.Product <= 0 || o.Plan <= 0 || name == "" || utf8.RuneCountInString(name) > 80 || seen[name] || products[[2]int64{o.Product, o.Plan}] {
				return invalid
			}
			seen[name] = true
			products[[2]int64{o.Product, o.Plan}] = true
			// Legacy name-only entries stay hidden until a channel and terms are approved.
			if o.approved(channel) {
				o.Name = name
				list = append(list, listing{terms: o.terms, URL: checkoutURL(o.Product, o.Plan)})
			}
		}
	}
	mux.HandleFunc("GET /api/pack-catalog", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(list)
	})
	return nil
}

func checkoutURL(product, plan int64) string {
	return fmt.Sprintf("https://checkout.freemius.com/product/%d/plan/%d/", product, plan)
}
