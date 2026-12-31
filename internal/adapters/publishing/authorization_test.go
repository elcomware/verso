package publishing

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

func TestAuthorizationPortal(t *testing.T) {
	for _, value := range []string{"", "http://unsafe.test", "https:///entry", "//bad.test", "https://user:pass@broker.test/",
		"https://broker.test/?token=hidden", "https://broker.test/#token", "https://good.test\\@bad.test"} {
		if authorizationPortal(value) != "" {
			t.Error("accepted invalid host configuration")
		}
	}
	const portal = "https://broker.example.test/authorize"
	t.Setenv("STUDIO_PUBLISH_AUTH_URL", portal)
	p := &fake{account: "urn:li:organization:42"}
	q := core.Queue{Providers: map[string]core.Publisher{"linkedin": p}, Grants: fixtureGrant}
	assert := func(id, want string) {
		t.Helper()
		r := httptest.NewRequest("GET", "/api/channels/authorization/"+id, nil)
		r.SetPathValue("channel", id)
		w := httptest.NewRecorder()
		authorizationHandler(q).ServeHTTP(w, r)
		var result map[string]string
		if w.Code != http.StatusOK || w.Header().Get("Cache-Control") != "no-store" || json.Unmarshal(w.Body.Bytes(), &result) != nil || result["portal"] != want || p.sends.Load() != 0 {
			t.Fatalf("%s unexpected portal response: %s", id, w.Body)
		}
	}
	assert("linkedin", portal)
	assert("instagram", "")
	q.CanAutomate = func(context.Context) bool { return false }
	assert("linkedin", "")
	q.CanAutomate = nil
	q.Allowance = func(context.Context, string, bool, bool) int { return 0 }
	assert("linkedin", "")
	q.Allowance = nil
	q.Grants = nil
	assert("linkedin", "")
}
