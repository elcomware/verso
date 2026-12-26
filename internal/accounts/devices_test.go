package accounts

import (
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestThreeDevicesWithoutProjectStorage(t *testing.T) {
	f, _ := sandboxFixture(t)
	f.s.annual.transport = &testSale{f: f}
	a := f.login(f.owner, "linux")
	if a.ProjectSync || a.DevicesUsed != 1 || a.DeviceLimit != 3 {
		t.Fatal("wrong default access")
	}
	f.call("activate", a.Token, `{"offer":"mini","key":"plan-key"}`, 200)
	f.call("activate", a.Token, `{"offer":"pack.The ritual","key":"pack-key"}`, 200)
	b := f.login(f.owner, "android")
	c := f.login(f.owner, "Web")
	if c.DevicesUsed != 3 || c.Tier != "mini" || len(c.Packs) != 1 || b.Tier != "mini" {
		t.Fatal("purchase not restored")
	}
	for _, path := range []string{"/v1/projects", "/v1/projects/one", "/v1/projects/one/sources/audio/0"} {
		for _, method := range []string{"GET", "PUT", "DELETE"} {
			req := httptest.NewRequest(method, path, strings.NewReader("{}"))
			req.Header.Set("Authorization", "Bearer "+a.Token)
			w := httptest.NewRecorder()
			f.s.ServeHTTP(w, req)
			if w.Code != 403 {
				t.Fatalf("%s %s accepted: %d", method, path, w.Code)
			}
		}
	}
	f.call("auth/request", "", fmt.Sprintf(`{"email":%q}`, f.owner), 200)
	proof := fmt.Sprintf(`{"email":%q,"code":%q,"device":"linux"}`, strings.ToUpper(f.owner), f.m[f.owner])
	f.call("auth/verify", "", proof, 423)
	f.call("auth/verify", "", proof, 401)
	other := f.login("different@example.org", "linux")
	f.call("logout-others", a.Token, `{"account":"different"}`, 400)
	f.call("logout-others", a.Token, "{}", 200)
	f.call("me", b.Token, "", 401)
	f.call("me", c.Token, "", 401)
	f.call("me", other.Token, "", 200)
	if st := f.call("me", a.Token, "", 200); st.DevicesUsed != 1 || st.Tier != "mini" || len(st.Packs) != 1 {
		t.Fatal("wrong account or licence removed")
	}
	if d := f.login(f.owner, "linux"); d.DevicesUsed != 2 || d.Tier != "mini" || len(d.Packs) != 1 {
		t.Fatal("replacement failed")
	}
}
func TestDeviceLimitAndExpiry(t *testing.T) {
	f := setup(t)
	if ConfigureAccess(f.s, 0, false) == nil || ConfigureAccess(f.s, 1001, false) == nil {
		t.Fatal("accepted invalid device count")
	}
	if err := ConfigureAccess(f.s, 1, false); err != nil {
		t.Fatal(err)
	}
	a := f.login(f.owner, "linux")
	if a.DeviceLimit != 1 {
		t.Fatal("limit ignored")
	}
	f.now = a.SessionExpiresAt.Add(time.Second)
	b := f.login(f.owner, "linux")
	if b.DevicesUsed != 1 {
		t.Fatal("stale slot")
	}
	f.call("me", a.Token, "", 401)
	f.call("logout", b.Token, "{}", 200)
	if f.login(f.owner, "Web").DevicesUsed != 1 {
		t.Fatal("sign out did not release slot")
	}
}
