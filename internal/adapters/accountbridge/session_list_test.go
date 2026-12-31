package accountbridge

import (
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/ports"
)

func TestDeviceListBoundToCurrentAccount(t *testing.T) {
	s := session{AccountID: strings.Repeat("a", 32), Email: "a@example.test", Token: "abc", Expiry: time.Now().Add(time.Hour)}
	b := bridge{active: &workspace{session: s}}
	v := result{AccountID: s.AccountID, Email: s.Email, DevicesUsed: 1, DeviceLimit: 3, Sessions: []ports.DeviceSession{{Device: "desktop-test", Current: true, ExpiresAt: s.Expiry}}}
	check := func(want bool) {
		t.Helper()
		w := httptest.NewRecorder()
		b.report(w, v, "")
		if strings.Contains(w.Body.String(), "desktop-test") != want {
			t.Fatal("unexpected device disclosure")
		}
	}
	check(true)
	v.AccountID = strings.Repeat("b", 32)
	check(false)
	v.AccountID = s.AccountID
	b.active.session = session{}
	check(false)
}
