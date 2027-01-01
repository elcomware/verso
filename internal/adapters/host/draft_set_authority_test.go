//go:build !commercial

package host

import (
	"database/sql"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/elcomware/verso/internal/adapters/accountbridge"
	"github.com/elcomware/verso/internal/adapters/accounts"
	"github.com/elcomware/verso/internal/testsupport/google"
)

func TestDraftSetCombinedPermission(t *testing.T) {
	db, e := sql.Open("sqlite", ":memory:")
	if e != nil {
		t.Fatal(e)
	}
	db.SetMaxOpenConns(1)
	defer db.Close()
	authority, e := accounts.New(db, nil)
	if e == nil {
		e = accounts.ConfigureGoogle(authority, testgoogle.ClientID, testgoogle.Secret, testgoogle.Callback)
	}
	if e == nil {
		e = accounts.ConfigureAccess(authority, 3, true)
	}
	if e != nil {
		t.Fatal(e)
	}
	server := httptest.NewServer(authority)
	defer server.Close()
	open := func() *testDevice {
		h, stop, e := accountbridge.New(accountbridge.Config{Open: openStudio, Origin: server.URL, Directory: t.TempDir(), Device: "browser"})
		if e != nil {
			t.Fatal(e)
		}
		t.Cleanup(stop)
		d := &testDevice{t, h, stop, ""}
		d.call("GET", "billing", "", 200)
		return d
	}
	owner, other := open(), open()
	identity := decodeSync[struct{ AccountID string }](t, owner.login("draftset-owner@example.org", authority))
	other.login("draftset-other@example.org", authority)
	route := "v1/workspaces/" + identity.AccountID + "/draft-sets"
	owner.call("GET", route+"/missing", "", 404)
	owner.call("GET", route, "", 200)
	owner.call("GET", route+"/manifest/missing", "", 404)
	owner.call("GET", route+"/source/missing", "", 204)
	owner.call("GET", route+"/source/missing/revision/1", "", 404)
	owner.call("GET", route+"/source/missing/revision/01", "", 404)
	other.call("POST", route+"/mixed", "{}", 403)
	other.call("GET", route+"/missing", "", 403)
	other.call("GET", route, "", 403)
	other.call("GET", route+"/manifest/missing", "", 403)
	other.call("GET", route+"/source/missing", "", 403)
	change := func(role string) {
		t.Helper()
		if _, e := db.Exec("UPDATE workspace_memberships SET role=? WHERE account=?", role, identity.AccountID); e != nil {
			t.Fatal(e)
		}
	}
	change("brand-manager")
	owner.call("GET", route, "", 200)
	owner.call("GET", "draft-sets", "", 200)
	owner.call("POST", route+"/mixed", "{}", 403)
	owner.call("POST", "draft-sets/mixed", "{}", 403)
	owner.call("POST", route, "{}", 400)
	change("reviewer")
	owner.call("GET", route, "", 403)
	owner.call("GET", "draft-sets/manifest/missing", "", 403)
	owner.call("GET", "draft-sets/source/missing", "", 403)
	owner.call("POST", route, "{}", 403)
	owner.call("POST", "draft-sets/mixed", "{}", 403)
	owner.call("GET", route+"/missing", "", 403)
	change("editor")
	owner.call("POST", route+"/mixed", "{}", 400)
	owner.call("POST", "draft-sets/mixed", "{}", 400)
	// Actual valid reviewed request is still denied on the verified Free plan.
	body, e := os.ReadFile("../../domain/draftset/testdata/agent-v1-en.json")
	if e != nil {
		t.Fatal(e)
	}
	owner.call("POST", route+"/mixed", string(body), 403)
	owner.call("GET", route+"/proposal-1", "", 404)
	owner.call("POST", route+"/proposal-1/approve", "{}", 404)
	owner.call("POST", "draft-sets/proposal-1/publish", "{}", 404)
}
