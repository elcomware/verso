//go:build !commercial

package main

import (
	"database/sql"
	"net/http/httptest"
	"testing"

	"github.com/elcomware/social-studio/internal/accountbridge"
	"github.com/elcomware/social-studio/internal/accounts"
	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
	"github.com/elcomware/social-studio/internal/testgoogle"
)

func TestProjectVersionChoices(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)

	host, err := accounts.New(db, nil)
	if err == nil {
		err = accounts.ConfigureGoogle(host, testgoogle.ClientID, testgoogle.Secret, testgoogle.Callback)
	}
	if err != nil {
		t.Fatal(err)
	}
	if err = accounts.ConfigureAccess(host, 3, true); err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(host)
	defer server.Close()
	device := func(email, name string) *testDevice {
		h, stop, err := accountbridge.New(accountbridge.Config{Open: openStudio, Origin: server.URL, Directory: t.TempDir(), Device: name})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(stop)
		d := &testDevice{t, h, stop, ""}
		d.call("GET", "billing", "", 200)
		d.login(email, host)
		return d
	}
	const email = "writer@example.org"
	a, b, c := device(email, "phone"), device(email, "linux"), device("other@example.org", "web")
	doc := project.Project{ID: "cover", Schema: 2, Name: "First", Locale: "en", Format: "portrait", Pages: []project.Page{{ID: "page", Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver", EN: project.Copy{Title: "Study"}, FR: project.Copy{Title: "Étude"}}}}
	const path = "project-sync/cover"
	const versions = path + "/versions"
	read := func(d *testDevice, id string) project.Project {
		return decodeSync[project.Project](t, d.call("GET", "projects/"+id, "", 200))
	}
	edit := func(d *testDevice, name, state string) {
		v := read(d, "cover")
		v.Name = name
		d.transfer("PUT", "projects/cover", wire(t, v), state, 0)
	}
	for _, d := range []*testDevice{a, c} {
		d.transfer("PUT", "projects/cover", wire(t, doc), "local", 0)
		d.call("GET", versions, "", 404)
		d.transfer("POST", path, `{"enabled":true,"revision":1}`, "synced", 0)
	}
	b.transfer("GET", "projects", "", "synced", 0)
	edit(a, "Morning", "synced")
	edit(b, "Local", "conflict")
	review := func(d *testDevice) projectsync.Review {
		return decodeSync[projectsync.Review](t, d.call("GET", versions, "", 200))
	}
	v := review(b)
	if !v.Dirty || !v.Behind || v.Local != 2 || v.Cloud != 2 || len(v.Versions) != 2 || v.Versions[1].Author != email || v.Versions[0].Updated.IsZero() {
		t.Fatalf("comparison %+v", v)
	}
	if r := review(c); len(r.Versions) != 1 || r.Versions[0].Author == email {
		t.Fatal("history crossed account boundary")
	}
	c.call("GET", versions+"/2", "", 404)
	b.call("GET", versions+"/0", "", 400)
	b.call("POST", path+"/resolve", `{"action":"replace","document":{}}`, 400)
	resolve := func(action string, local, cloud, version int64, copyID string, status int) {
		t.Helper()
		b.call("POST", path+"/resolve", wire(t, projectsync.Decision{Action: action, Local: local, Cloud: cloud, Revision: version, CopyID: copyID}), status)
	}
	resolve("restore", 2, 2, 1, "", 409)
	resolve("both", 2, 2, 2, "cover", 400)
	edit(a, "Afternoon", "synced")
	resolve("replace", 2, 2, 2, "", 409)
	resolve("both", 2, 2, 2, "copy", 409)
	edit(b, "Evening", "conflict")
	resolve("replace", 2, 3, 3, "", 409)
	resolve("both", 3, 3, 3, "copy", 200)
	if read(b, "cover").Name != "Afternoon" || read(b, "copy").Name != "Evening (conflict copy)" {
		t.Fatal("lost conflict copy")
	}
	if decodeSync[projectsync.Info](t, b.call("GET", "project-sync/copy", "", 200)).Enabled {
		t.Fatal("copy opted in")
	}
	edit(a, "Next", "synced")
	edit(b, "Keep this", "conflict")
	resolve("replace", 5, 4, 4, "", 200)
	if got := review(b); got.Cloud != 5 || got.Dirty || got.Behind {
		t.Fatal(got)
	}
	if prev := decodeSync[project.Project](t, b.call("GET", versions+"/4", "", 200)); prev.Name != "Next" {
		t.Fatal("replacement discarded original")
	}
	resolve("restore", 5, 5, 2, "", 200)
	if read(b, "cover").Name != "Morning" || len(review(b).Versions) != 6 {
		t.Fatal("restore was not a new version")
	}
	a.transfer("GET", "projects", "", "synced", 0)
	if read(a, "cover").Name != "Morning" {
		t.Fatal("restore not synced")
	}
	edit(a, "Tomorrow", "synced")
	resolve("refresh", 6, 7, 7, "", 200)
	if read(b, "cover").Name != "Tomorrow" {
		t.Fatal("refresh failed")
	}
	b.transfer("DELETE", "projects/cover", "", "synced", 7)
	var n int
	if err = db.QueryRow("SELECT COUNT(*) FROM account_versions").Scan(&n); err != nil || n != 0 {
		t.Fatalf("history not deleted %d %v", n, err)
	}
}
