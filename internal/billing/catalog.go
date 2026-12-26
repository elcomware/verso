package billing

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
	Name    string `json:"name"`
	Product int64  `json:"product"`
	Plan    int64  `json:"plan"`
}
type listing struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

// MountCatalog only exposes operator-specified product IDs on direct builds.
// Pack files never supply checkout links, account data or prices.
func MountCatalog(mux *http.ServeMux, raw string) error {
	list := []listing{}
	if strings.TrimSpace(raw) != "" {
		var offers []offer
		invalid := errors.New("check STUDIO_FREEMIUS_PACKS names and positive numeric product and plan IDs")
		d := json.NewDecoder(strings.NewReader(raw))
		d.DisallowUnknownFields()
		if len(raw) > 16384 || d.Decode(&offers) != nil || d.Decode(new(any)) != io.EOF || len(offers) > 50 {
			return invalid
		}
		seen := map[string]bool{}
		for _, o := range offers {
			name := strings.TrimSpace(o.Name)
			if o.Product <= 0 || o.Plan <= 0 || name == "" || utf8.RuneCountInString(name) > 80 || seen[name] {
				return invalid
			}
			seen[name] = true
			list = append(list, listing{Name: name, URL: checkoutURL(o.Product, o.Plan)})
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
