package accountbridge

import (
	"encoding/json"
	"net/http"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/payments/gateways"
)

// WithPublicPrices decorates only the web bootstrap. Using the same wrapper
// for guest, account and direct licensing keeps display prices out of the
// provider and entitlement logic. Preserve the active workspace headers.
func WithPublicPrices(next http.Handler, prices map[plans.Tier]gateways.PublicPrice) http.Handler {
	if len(prices) == 0 {
		return next
	}
	public, _ := json.Marshal(prices)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/api/billing" {
			next.ServeHTTP(w, r)
			return
		}
		v := &billingResponse{header: w.Header(), code: http.StatusOK}
		next.ServeHTTP(v, r)
		if v.code != http.StatusOK {
			w.WriteHeader(v.code)
			_, _ = w.Write(v.Bytes())
			return
		}
		var report map[string]json.RawMessage
		w.Header().Del("Content-Length")
		if json.Unmarshal(v.Bytes(), &report) != nil || report == nil {
			fail(w, http.StatusServiceUnavailable)
			return
		}
		report["publicPrices"] = public
		reply(w, v.code, report)
	})
}
