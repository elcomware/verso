//go:build !commercial

package main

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

	"github.com/elcomware/social-studio/internal/accountbridge"
	"github.com/elcomware/social-studio/internal/accounts"
	"github.com/elcomware/social-studio/internal/adapters/native"
	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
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
			inbox := make(testInbox, 1)
			host, err := accounts.New(db, inbox, nil)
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
			call(owner, "GET", "", "", 401)
			identity := decodeSync[struct{ AccountID string }](t, owner.login("writer@example.org", inbox))
			other.login("second@example.org", inbox)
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
			var b bytes.Buffer
			if err = png.Encode(&b, image.NewRGBA(image.Rect(0, 0, 8, 8))); err != nil {
				t.Fatal(err)
			}
			imageURL := "data:image/png;base64," + base64.StdEncoding.EncodeToString(b.Bytes())
			body := wire(t, map[string]any{"id": "onlyhere", "channel": "linkedin", "project": "Updated", "image": imageURL, "caption": "One", "auto": false})
			call(owner, "POST", jobs, body, 200)
			if !strings.Contains(call(owner, "GET", jobs, "", 200), "onlyhere") {
				t.Fatal("job not listed")
			}
			call(owner, "GET", jobs+"/onlyhere/media", "", 200)
			call(owner, "GET", path+"/billing", "", 404)
			call(owner, "POST", path+"/account/logout", "{}", 404)
			for _, p := range []string{projects, one, one + "/revisions/1", audio + "0", jobs, jobs + "/onlyhere/media"} {
				call(other, "GET", p, "", 403)
			}
			call(other, "DELETE", jobs+"/onlyhere", "", 403)
			call(other, "PUT", one, wire(t, doc), 403)
			call(owner, "DELETE", jobs+"/onlyhere", "", 200)
			if _, err = db.Exec("DELETE FROM sessions"); err != nil {
				t.Fatal(err)
			}
			call(owner, "GET", one, "", 401)
			call(owner, "POST", jobs, body, 401)
		})
	}
}
