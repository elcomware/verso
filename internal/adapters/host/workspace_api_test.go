//go:build !commercial

package host

import (
	"bytes"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"image"
	"image/png"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/adapters/accountbridge"
	"github.com/elcomware/verso/internal/adapters/accounts"
	"github.com/elcomware/verso/internal/adapters/native"
	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
	"github.com/elcomware/verso/internal/testsupport/google"
)

func TestSignedWorkspaceContract(t *testing.T) {
	for _, target := range []string{"browser", "desktop", "mobile"} {
		t.Run(target, func(t *testing.T) {
			db, err := sql.Open("sqlite", ":memory:")
			if err != nil {
				t.Fatal(err)
			}
			db.SetMaxOpenConns(1)
			defer db.Close()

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
			open := func() *testDevice {
				h, stop, err := accountbridge.New(accountbridge.Config{Open: openStudio, Origin: server.URL, Directory: t.TempDir(), Device: target, Mobile: target == "mobile"})
				if err != nil {
					t.Fatal(err)
				}
				t.Cleanup(stop)
				d := &testDevice{t, h, stop, ""}
				d.call("GET", "billing", "", 200)
				return d
			}
			owner, other := open(), open()
			call := func(d *testDevice, method, path, body string, want int) string {
				t.Helper()
				path = "v1/workspaces" + path
				if target == "browser" {
					return d.call(method, path, body, want)
				}
				res, err := native.Dispatch(t.Context(), d.h, method, "/api/"+path, body, map[string]string{"Content-Type": "application/json", generationHeader: d.generation})
				if err != nil || res.Status != want || res.Headers[generationHeader] != d.generation || strings.Contains(res.Body, `"token"`) {
					t.Fatalf("%s %s: wanted %d got %d %v %.100s", method, path, want, res.Status, err, res.Body)
				}
				return res.Body
			}
			const versions = "kit-releases"
			const release = `{"base":0,"brand":{"name":"Studio","logo":"","ink":"#222222","paper":"#FFFFFF","accent":"#8E5410","font":"Inter"}}`
			owner.call("POST", versions, release, 404)
			call(owner, "GET", "", "", 401)
			identity := decodeSync[struct{ AccountID string }](t, owner.login("writer@example.org", host))
			other.login("second@example.org", host)
			list := decodeSync[[]struct {
				ID, Role  string
				Resources []string
			}](t, call(owner, "GET", "", "", 200))
			if len(list) != 1 || list[0].Role != "owner" || len(list[0].Resources) != 4 || list[0].ID != identity.AccountID {
				t.Fatal(list)
			}
			path := "/" + identity.AccountID
			projects := path + "/projects"
			one := projects + "/post"
			jobs := path + "/jobs"
			doc := project.Project{ID: "post", Schema: 2, Name: "Proof", Locale: "fr", Format: "portrait", Pages: []project.Page{{ID: "page", Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver", EN: project.Copy{Title: "Proof"}, FR: project.Copy{Title: "Épreuve"}}}}
			call(owner, "PUT", one, wire(t, doc), 200)
			call(owner, "GET", projects, "", 200)
			doc = decodeSync[project.Project](t, call(owner, "GET", one, "", 200))
			if doc.Revision != 1 || doc.Name != "Proof" {
				t.Fatal("save")
			}
			call(owner, "GET", one+"/revisions", "", 404)
			call(owner, "POST", one+"/sync", `{"enabled":true,"revision":1}`, 200)
			doc.Name = "Updated"
			call(owner, "PUT", one, wire(t, doc), 200)
			review := decodeSync[projectsync.Review](t, call(owner, "GET", one+"/revisions", "", 200))
			if len(review.Versions) != 2 || review.Cloud != 2 {
				t.Fatal(review)
			}
			if old := decodeSync[project.Project](t, call(owner, "GET", one+"/revisions/1", "", 200)); old.Name != "Proof" {
				t.Fatal("old proof lost")
			}
			audio := one + "/assets/audio/"
			data := []byte("test audio piece")
			part := sha256.Sum256(data)
			digest := sha256.Sum256(part[:])
			piece := projectsync.Piece{Metadata: projectsync.Metadata{MIME: "audio/wav", Size: len(data), Hash: hex.EncodeToString(digest[:])}, Data: data}
			call(owner, "PUT", audio+"0", wire(t, piece), 200)
			if got := decodeSync[projectsync.Piece](t, call(owner, "GET", audio+"0", "", 200)); !bytes.Equal(got.Data, data) {
				t.Fatal("asset")
			}
			legacy := decodeSync[projectsync.MixManifest](t, call(owner, "GET", one+"/assets/mix/0", "", 200))
			if legacy.Published || len(legacy.Tracks) != 1 || legacy.Tracks[0].Approved {
				t.Fatal("assumed recording rights")
			}
			legacy.ShareAudio = true
			call(owner, "PUT", one+"/assets/mix/0", wire(t, legacy), 400)
			legacy.Tracks = []projectsync.MixTrack{}
			empty := decodeSync[projectsync.MixManifest](t, call(owner, "PUT", one+"/assets/mix/0", wire(t, legacy), 200))
			if !empty.Published || len(empty.Tracks) != 0 || empty.Tracks == nil {
				t.Fatal("empty mix lost publication marker")
			}
			call(owner, "GET", audio+"0", "", 404)
			call(owner, "PUT", audio+"0", wire(t, piece), 200)
			if m := decodeSync[projectsync.MixManifest](t, call(owner, "GET", one+"/assets/mix/0", "", 200)); m.Published || len(m.Tracks) != 1 {
				t.Fatal("individual upload was mistaken for a published mix")
			}
			var b bytes.Buffer
			if err = png.Encode(&b, image.NewRGBA(image.Rect(0, 0, 8, 8))); err != nil {
				t.Fatal(err)
			}
			imageURL := "data:image/png;base64," + base64.StdEncoding.EncodeToString(b.Bytes())
			body := wire(t, map[string]any{"id": "onlyhere", "channel": "linkedin", "project": "Updated", "image": imageURL, "caption": "One", "auto": false})
			if omittedPlanner != 0 {
				// Membership cannot restore an omitted module, even via the workspace prefix.
				call(owner, "POST", jobs, body, 404)
				call(owner, "GET", jobs, "", 404)
				call(other, "GET", one, "", 403)
				call(other, "PUT", one, wire(t, doc), 403)
				return
			}
			call(owner, "POST", jobs, body, 200)
			if !strings.Contains(call(owner, "GET", jobs, "", 200), "onlyhere") {
				t.Fatal("job not listed")
			}
			call(owner, "GET", jobs+"/onlyhere/media", "", 200)
			call(owner, "GET", path+"/billing", "", 404)
			call(owner, "POST", path+"/account/logout", "{}", 404)
			for _, p := range []string{projects, one, one + "/revisions/1", audio + "0", one + "/assets/mix/0", jobs, jobs + "/onlyhere/media"} {
				call(other, "GET", p, "", 403)
			}
			call(other, "DELETE", jobs+"/onlyhere", "", 403)
			call(other, "PUT", one, wire(t, doc), 403)
			// A new role applies to the same session and generation immediately,
			// including the original unversioned entry points.
			change := func(role string, revoked bool) {
				t.Helper()
				if _, err := db.Exec("UPDATE workspace_memberships SET role=?,revoked=? WHERE account=?", role, revoked, identity.AccountID); err != nil {
					t.Fatal(err)
				}
			}
			grant := func(role string) projectsync.Workspace {
				t.Helper()
				view := decodeSync[struct{ Workspace projectsync.Workspace }](t, owner.call("GET", "billing", "", 200)).Workspace
				if view.ID != identity.AccountID || view.Role != role {
					t.Fatal(view)
				}
				if role != "revoked" {
					current := decodeSync[[]projectsync.Workspace](t, call(owner, "GET", "", "", 200))
					if len(current) != 1 || wire(t, current[0]) != wire(t, view) {
						t.Fatal("inconsistent grant")
					}
				}
				return view
			}
			if !grant("owner").Allows("projects.delete") {
				t.Fatal("owner cannot delete")
			}
			owner.call("POST", versions, release, 403)
			change("brand-manager", false)
			manager := grant("brand-manager")
			if !manager.Allows("kits.publish") || manager.Allows("jobs.publish") || manager.Allows("jobs.write") {
				t.Fatal("brand approval changed queue rights", manager)
			}
			owner.call("POST", "deliveries", "{}", 403)
			owner.call("POST", "deliveries/onlyhere/confirm", "{}", 403)
			if syncservice.Offline(identity.AccountID, "brand-manager").Allows("kits.publish") {
				t.Fatal("Offline profile must not approve new kits")
			}
			owner.call("POST", versions, release, 201)
			owner.call("POST", versions, release, 409)
			if other.call("GET", versions, "", 200) != "[]" {
				t.Fatal("release escaped the local workspace")
			}
			change("editor", false)
			editor := grant("editor")
			if !editor.Allows("projects.write") || editor.Allows("projects.delete") || editor.Allows("jobs.approve") {
				t.Fatal(editor)
			}
			owner.call("POST", versions, release, 403)
			owner.call("GET", versions+"/1", "", 200)
			owner.call("PUT", "kits", `{"brand":null,"packs":[]}`, 200)
			if !strings.Contains(owner.call("GET", versions+"/1", "", 200), "Studio") {
				t.Fatal("personal default replaced approved kit")
			}
			for _, action := range []string{"approve", "withdraw"} {
				call(owner, "POST", jobs+"/onlyhere/"+action, "{}", 403)
				owner.call("POST", "deliveries/onlyhere/"+action, "{}", 403)
			}
			call(owner, "DELETE", one, "", 403)
			owner.call("DELETE", "projects/post", "", 403)
			current := decodeSync[project.Project](t, call(owner, "GET", one, "", 200))
			current.Name = "Editorial"
			saved := decodeSync[project.Project](t, call(owner, "PUT", one, wire(t, current), 200))
			submission := wire(t, map[string]any{"id": "locked", "project": saved.Name, "image": imageURL, "channel": "linkedin", "caption": "Look", "review": map[string]any{"projectId": "post", "pageId": "page", "revision": saved.Revision, "audience": "limited"}})
			call(owner, "POST", jobs, submission, 200)
			change("reviewer", false)
			member := grant("reviewer")
			owner.call("GET", versions, "", 403)
			owner.call("POST", versions, release, 403)
			if len(member.Actions) != 3 || !member.Allows("jobs.read") || !member.Allows("jobs.comment") || !member.Allows("reviews.read") {
				t.Fatal(member)
			}
			for _, p := range []string{projects, one, one + "/revisions", audio + "0", one + "/assets/mix/0"} {
				call(owner, "GET", p, "", 403)
			}
			for _, p := range []string{"projects", "kits", "media/sources", "project-sync/post", "project-sources/post/audio/0", "project-sources/post/mix/0"} {
				owner.call("GET", p, "", 403)
			}
			owner.call("GET", "channels", "", 200)
			owner.call("GET", "deliveries", "", 200)
			owner.call("GET", "account/reviews", "", 200)
			call(owner, "GET", jobs+"/locked/media", "", 200)
			thread := decodeSync[struct{ Fingerprint string }](t, call(owner, "GET", jobs+"/locked/comments", "", 200))
			note := wire(t, map[string]any{"id": "note", "fingerprint": thread.Fingerprint, "pageId": "page", "atMs": 0, "locale": "en", "text": "Hold this version"})
			owner.call("POST", "deliveries/locked/comments", note, 200)
			if !strings.Contains(call(owner, "GET", jobs+"/locked/comments", "", 200), "Hold this version") {
				t.Fatal("review note not saved")
			}
			call(owner, "POST", jobs, body, 403)
			owner.call("POST", "deliveries", body, 403)
			for _, action := range []string{"approve", "withdraw", "replace", "confirm", "handoff", "reconcile"} {
				call(owner, "POST", jobs+"/locked/"+action, "{}", 403)
				owner.call("POST", "deliveries/locked/"+action, "{}", 403)
			}
			owner.call("DELETE", "deliveries/onlyhere", "", 403)
			call(owner, "DELETE", jobs+"/onlyhere", "", 403)
			change("reviewer", true)
			if len(grant("revoked").Actions) != 0 {
				t.Fatal("revoked membership still grants actions")
			}
			call(owner, "GET", "", "", 403)
			call(owner, "GET", jobs, "", 403)
			owner.call("GET", "deliveries", "", 403)
			owner.call("GET", "account/reviews", "", 403)
			owner.call("POST", "deliveries/locked/comments", note, 403)
			change("owner", false)
			call(owner, "DELETE", jobs+"/onlyhere", "", 200)
			if _, err = db.Exec("DELETE FROM sessions"); err != nil {
				t.Fatal(err)
			}
			call(owner, "GET", one, "", 401)
			call(owner, "POST", jobs, body, 401)
		})
	}
}
