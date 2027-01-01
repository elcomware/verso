//go:build !commercial

package host

import (
	"database/sql"
	"net/http/httptest"
	"testing"

	"github.com/elcomware/verso/internal/adapters/accountbridge"
	"github.com/elcomware/verso/internal/adapters/accounts"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/testsupport/google"
)

func TestControlledCampaignSelectedWorkspaceAuthority(t *testing.T) {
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
	owner.call("GET", "v1/workspaces", "", 401)
	identity := decodeSync[struct{ AccountID string }](t, owner.login("campaign-owner@example.org", authority))
	other.login("campaign-other@example.org", authority)
	path := "v1/workspaces/" + identity.AccountID
	doc := project.Project{ID: "post", Schema: 2, Name: "School", Locale: "fr", Format: "portrait", Pages: []project.Page{{ID: "page", Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver", EN: project.Copy{Title: "2027-02-12"}}}}
	owner.call("PUT", path+"/projects/post", wire(t, doc), 200)
	body := `{"source":{"id":"school","revision":1,"facts":[{"id":"date","kind":"date","date":"2027-02-12"}]},"targets":[{"id":"title","factId":"date","projectId":"post","projectRevision":1,"pageId":"page","field":"title","locale":"en"}]}`
	owner.call("POST", path+"/campaigns", body, 201)
	owner.call("GET", path+"/campaigns/school", "", 200)
	owner.call("GET", path+"/campaigns/project/post", "", 200)
	owner.call("GET", path+"/campaigns/project/post/origin", "", 404)
	owner.call("GET", path+"/campaigns/document/missing", "", 404)
	other.call("GET", path+"/campaigns/school", "", 403)
	other.call("GET", path+"/campaigns/project/post", "", 403)
	other.call("GET", path+"/campaigns/project/post/origin", "", 403)
	other.call("GET", path+"/campaigns/document/missing", "", 403)
	other.call("GET", "campaigns/project/post", "", 404)
	other.call("GET", "campaigns/school", "", 404)
	other.call("POST", "campaigns", body, 404)
	apply := `{"requestId":"apply-one","linkId":"title","sourceRevision":2,"projectRevision":1}`
	other.call("POST", path+"/campaigns/school/apply", apply, 403)
	other.call("POST", path+"/campaigns/school/undo-application", apply, 403)
	correction := `{"id":"school","revision":2,"facts":[{"id":"date","kind":"date","date":"2027-02-19"}]}`
	change := func(role string) {
		t.Helper()
		if _, e := db.Exec("UPDATE workspace_memberships SET role=? WHERE account=?", role, identity.AccountID); e != nil {
			t.Fatal(e)
		}
	}
	change("reviewer")
	owner.call("GET", path+"/campaigns/school", "", 403)
	owner.call("GET", path+"/campaigns/project/post", "", 403)
	owner.call("GET", "campaigns/project/post/origin", "", 403)
	owner.call("GET", path+"/campaigns/document/missing", "", 403)
	owner.call("GET", "campaigns/document/missing", "", 403)
	owner.call("GET", "campaigns/school", "", 403)
	owner.call("POST", path+"/campaigns/school/correct", correction, 403)
	owner.call("POST", path+"/campaigns/school/apply", apply, 403)
	owner.call("POST", path+"/campaigns/school/undo-application", apply, 403)
	owner.call("POST", "campaigns", body, 403)
	change("editor")
	owner.call("GET", path+"/campaigns/school", "", 200)
	owner.call("POST", path+"/campaigns/school/correct", correction, 201)
	owner.call("POST", "campaigns/school/correct", correction, 409)
	connected := decodeSync[map[string]any](t, owner.call("GET", path+"/campaigns/school", "", 200))
	if _, exists := connected["actions"]; exists {
		t.Fatal("connected workspace advertised local apply", connected)
	}
	owner.call("POST", path+"/campaigns/school/apply", apply, 404)
	owner.call("POST", path+"/campaigns/school/undo-application", apply, 404)
	owner.call("POST", "campaigns/school/apply", apply, 404)

	owner.call("POST", path+"/campaigns/school/approve", "{}", 404)
	owner.call("POST", "campaigns/school/publish", "{}", 404)
	owner.call("GET", path+"/campaigns/school", "", 200)
}
