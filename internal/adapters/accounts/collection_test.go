package accounts

import (
	"encoding/json"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/collection"
)

func TestPrivateCatalogue(t *testing.T) {
	f := setup(t)
	a := f.login("one@example.test", "phone")
	b := f.login("two@example.test", "desktop")
	f.s.marks = [][]byte{{1}, {2}, {3}}
	call := func(token string, want int) {
		t.Helper()
		r := httptest.NewRequest("GET", "/v1/collection", nil)
		r.Header.Set("Authorization", "Bearer "+token)
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, r)
		if w.Code != want || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("got %d", w.Code)
		}
		if want == 404 && w.Body.Len() != 0 {
			t.Fatal("private metadata returned")
		}
		if want == 200 {
			var p collection.Pack
			var d struct{ Items []json.RawMessage }
			if json.Unmarshal(w.Body.Bytes(), &p) != nil || p.Account != a.AccountID || json.Unmarshal(p.Catalogue, &d) != nil || len(d.Items) != 6 {
				t.Fatal("catalogue invalid")
			}
		}
	}
	call(a.Token, 404)
	if _, err := f.s.db.Exec("INSERT INTO private_pack_grants(account,until) VALUES(?,?)", a.AccountID, f.now.Add(time.Minute).Unix()); err != nil {
		t.Fatal(err)
	}
	if localTrialBuild {
		// An isolated Drive trial has no private catalogue, even with a grant.
		call(a.Token, 404)
	} else {
		call(a.Token, 200)
	}
	call(b.Token, 404)
	f.now = f.now.Add(time.Minute)
	call(a.Token, 404)
}
