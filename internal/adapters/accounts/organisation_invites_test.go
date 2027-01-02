package accounts

import (
	"encoding/json"
	"fmt"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestOrganisationInvitationExpiryAndOwnerRenewal(t *testing.T) {
	f := setup(t)
	owner := f.login(f.owner, "owner")
	target := f.login("person@example.org", "target")
	outsider := f.login("outsider@example.org", "outsider")
	call := func(who status, method, path, body string, want int) map[string]any {
		t.Helper()
		r := httptest.NewRequest(method, "/v1/organisations"+path, strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer "+who.Token)
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s got %d want %d: %s", method, path, w.Code, want, w.Body.String())
		}
		var result map[string]any
		if want == 200 && json.Unmarshal(w.Body.Bytes(), &result) != nil {
			t.Fatal(w.Body.String())
		}
		return result
	}
	org := call(owner, "POST", "/create", `{"name":"Local team","locale":"en","zone":"UTC"}`, 200)["created"].(string)
	other := call(outsider, "POST", "/create", `{"name":"Another team","locale":"en","zone":"UTC"}`, 200)["created"].(string)
	invite := fmt.Sprintf(`{"id":%q,"email":%q,"role":"editor"}`, org, target.Email)
	renew := fmt.Sprintf(`{"id":%q,"email":%q}`, org, target.Email)
	accept := fmt.Sprintf(`{"id":%q}`, org)
	person := func() map[string]any {
		t.Helper()
		for _, v := range call(owner, "GET", "/members/"+org, "", 200)["members"].([]any) {
			row := v.(map[string]any)
			if row["email"] == target.Email {
				return row
			}
		}
		t.Fatal("pending recipient missing")
		return nil
	}
	call(owner, "POST", "/invite", invite, 200)
	first := person()
	if err := migrations.SQLiteAccounts(f.s.db); err != nil {
		t.Fatal(err)
	}
	if person()["inviteExpiresAt"] != first["inviteExpiresAt"] {
		t.Fatal("restart changed deadline")
	}
	if first["inviteExpiresAt"] != f.now.Add(7*24*time.Hour).Format(time.RFC3339) || first["pending"] != true || first["invitationExpired"] != nil {
		t.Fatalf("unexpected new invite: %#v", first)
	}
	call(owner, "POST", "/invite", invite, 409)
	call(outsider, "POST", "/renew", renew, 403)
	f.now = f.now.Add(7 * 24 * time.Hour)
	expired := person()
	if expired["invitationExpired"] != true {
		t.Fatalf("expiry must be visible: %#v", expired)
	}
	incoming := call(target, "GET", "", "", 200)["organisations"].([]any)[0].(map[string]any)
	if incoming["invitationExpired"] != true {
		t.Fatal(incoming)
	}
	call(target, "POST", "/accept", accept, 403)
	call(owner, "POST", "/renew", fmt.Sprintf(`{"id":%q,"email":%q}`, other, target.Email), 403)
	call(owner, "POST", "/renew", renew, 200)
	next := person()
	if next["inviteExpiresAt"] != f.now.Add(7*24*time.Hour).Format(time.RFC3339) || next["invitationExpired"] != nil || next["role"] != "editor" {
		t.Fatal(next)
	}
	call(target, "POST", "/accept", accept, 200)
	active := person()
	if active["pending"] != nil || active["inviteExpiresAt"] != nil || active["invitationExpired"] != nil {
		t.Fatal(active)
	}
	call(owner, "POST", "/renew", renew, 403)
	// A pre-upgrade pending row with no deadline retains its original in-app
	// acceptance rule; renewal is the explicit migration to the new policy.
	if _, err := f.s.db.Exec("INSERT INTO organisation_members(organisation,account,role,pending) VALUES(?,?,'reviewer',1)", org, outsider.AccountID); err != nil {
		t.Fatal(err)
	}
	call(outsider, "POST", "/accept", accept, 200)
	newcomer := f.login("newcomer@example.org", "newcomer")
	pending := fmt.Sprintf(`{"id":%q,"email":%q,"role":"editor"}`, org, newcomer.Email)
	call(owner, "POST", "/invite", pending, 200)
	f.now = f.now.Add(7 * 24 * time.Hour)
	call(newcomer, "POST", "/decline", accept, 200)
	call(owner, "POST", "/renew", fmt.Sprintf(`{"id":%q,"email":%q}`, org, newcomer.Email), 403)
}
