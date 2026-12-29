package accountbridge

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/payments/gateways"
)

func TestPriceDisplayPreservesSessionsAndErrors(t *testing.T) {
	const original = `{"signedIn":true,"tier":"mini","matrix":{"mini":{"pages":12}}}`
	current := http.StatusOK
	next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set(workspaceHeader, "active-workspace")
		w.WriteHeader(current)
		_, _ = w.Write([]byte(original))
	})
	h := WithPublicPrices(next, map[plans.Tier]gateways.PublicPrice{plans.Max: {Currency: "GBP", AnnualMinor: 12345}})
	for _, query := range []struct {
		method, path string
		status       int
		expected     bool
	}{
		{"GET", "/api/billing", 200, true},
		{"GET", "/api/billing", 409, false},
		{"POST", "/api/billing/activate", 200, false},
		{"GET", "/api/account/policy", 200, false},
	} {
		current = query.status
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(query.method, query.path, nil))
		if w.Code != current || w.Header().Get(workspaceHeader) != "active-workspace" {
			t.Fatal("lost session or status")
		}
		if !query.expected {
			if w.Body.String() != original {
				t.Fatal("changed unrelated response")
			}
			continue
		}
		var result map[string]json.RawMessage
		if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
			t.Fatal(err)
		}
		if len(result) != 4 || string(result["matrix"]) != `{"mini":{"pages":12}}` || string(result["tier"]) != `"mini"` || string(result["signedIn"]) != "true" || result["publicPrices"] == nil {
			t.Fatalf("lost profile or plan settings: %s", w.Body.String())
		}
	}
}
