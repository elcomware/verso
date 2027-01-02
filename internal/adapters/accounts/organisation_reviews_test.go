package accounts

import (
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/ports/projectsync"
)

func TestOrganisationReviewScopeAndRevocation(t *testing.T) {
	f := setup(t)
	f.s.projectSync = true
	owner := f.login(f.owner, "owner")
	editor := f.login("editor@example.test", "editor")
	reader := f.login("reader@example.test", "reviewer")
	other := f.login("other@example.test", "other")
	stranger := f.login("external@example.test", "outside")
	run := func(q string, args ...any) {
		t.Helper()
		if _, err := f.s.db.Exec(q, args...); err != nil {
			t.Fatal(err)
		}
	}
	run("PRAGMA foreign_keys=ON")
	team, second := randomHex(16), randomHex(16)
	for _, id := range []string{team, second} {
		run("INSERT INTO organisations VALUES (?,?,?,'en','Africa/Lome')", id, owner.AccountID, id)
		run("INSERT INTO organisation_members(organisation,account,role,pending) VALUES(?,?,'reviewer',0)", id, other.AccountID)
		run("INSERT INTO organisation_members(organisation,account,role,pending) VALUES(?,?,'editor',0)", id, editor.AccountID)
		run("INSERT INTO organisation_members(organisation,account,role,pending) VALUES(?,?,'reviewer',1)", id, reader.AccountID)
	}
	for _, id := range []string{team, second, owner.AccountID} {
		run("INSERT INTO account_projects VALUES (?,'post',7,?)", id, `{"name":"`+id+`","pages":[{"id":"a","picture":"private source"},{"id":"b"}]}`)
	}
	run("INSERT INTO account_projects VALUES (?,'private',7,?)", team, `{"name":"Private","pages":[{"id":"a"},{"id":"b","edition":"account-brand"}]}`)
	call := func(actor status, org, method, suffix string, body any, want int) string {
		t.Helper()
		path := "/v1/reviews" + suffix
		if org != "" {
			path = "/organisations/" + org + path
		}
		payload := ""
		if body != nil {
			data, _ := json.Marshal(body)
			payload = string(data)
		}
		r := httptest.NewRequest(method, path, strings.NewReader(payload))
		r.Header.Set("Authorization", "Bearer "+actor.Token)
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, r)
		if w.Code != want || w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("X-Studio-Organisation") != org ||
			strings.Contains(w.Body.String(), "private source") || want != 200 && strings.Contains(w.Body.String(), reviewJPEG) {
			t.Fatalf("%s %s got %d want %d: %.120s", method, path, w.Code, want, w.Body.String())
		}
		return strings.TrimSpace(w.Body.String())
	}
	req := reviewRequest{Project: "post", Revision: 7, Recipient: reader.Email, Hours: 1, Pages: []reviewOutput{{ID: "a", Preview: reviewSample(t, 120)}}}
	issue := func(actor status, id string) string {
		t.Helper()
		var invitation projectsync.ReviewInvitation
		data := call(actor, id, "POST", "", req, 200)
		if err := json.Unmarshal([]byte(data), &invitation); err != nil || invitation.Owner != actor.Email || len(invitation.Pages) != 1 || invitation.Pages[0].Download {
			t.Fatal("incorrect organisation review")
		}
		return "/" + invitation.ID
	}
	personal := issue(owner, "")
	call(owner, team, "POST", "", req, 404)
	call(reader, team, "GET", "", nil, 403)
	run("UPDATE organisation_members SET pending=0 WHERE account=?", reader.AccountID)
	for _, address := range []string{stranger.Email, editor.Email} {
		bad := req
		bad.Recipient = address
		call(owner, team, "POST", "", bad, 404)
	}
	bad := req
	bad.Project = "private"
	call(owner, team, "POST", "", bad, 403)
	bad = req
	bad.Pages = []reviewOutput{{ID: "a", Preview: reviewSample(t, 200), Original: reviewSample(t, 500)}}
	call(owner, team, "POST", "", bad, 403)
	call(reader, team, "POST", "", req, 403)
	sent := issue(editor, team)
	separate := issue(owner, second)
	for _, org := range []string{team, second, ""} {
		list := call(reader, org, "GET", "", nil, 200)
		for scope, id := range map[string]string{team: sent, second: separate, "": personal} {
			if strings.Contains(list, id[1:]) != (scope == org) {
				t.Fatalf("leak into %s: %s", org, list)
			}
			want := 404
			if scope == org {
				want = 200
			}
			call(reader, org, "GET", id+"/a/preview", nil, want)
		}
	}
	for _, person := range []status{owner, other} {
		if got := call(person, team, "GET", "", nil, 200); got != "[]" {
			t.Fatal("unrelated grant", got)
		}
		call(person, team, "GET", sent+"/a/preview", nil, 404)
	}
	call(reader, team, "GET", sent+"/b/preview", nil, 404)
	call(reader, team, "GET", sent+"/a/original", nil, 404)
	call(reader, team, "DELETE", sent, nil, 403)
	call(owner, team, "DELETE", sent, nil, 404)
	call(editor, second, "DELETE", sent, nil, 404)
	call(editor, team, "DELETE", sent, nil, 200)
	call(reader, team, "GET", sent+"/a/preview", nil, 404)
	sent = issue(editor, team)
	run("UPDATE organisation_members SET role='brand-manager' WHERE organisation=? AND account=?", team, editor.AccountID)
	call(reader, team, "GET", sent+"/a/preview", nil, 404)
	call(editor, team, "GET", "", nil, 403)
	sent = issue(owner, team)
	run("DELETE FROM organisation_members WHERE organisation=? AND account=?", team, reader.AccountID)
	call(reader, team, "GET", sent+"/a/preview", nil, 403)
	run("INSERT INTO organisation_members(organisation,account,role,pending) VALUES(?,?,'reviewer',0)", team, reader.AccountID)
	call(reader, team, "GET", sent+"/a/preview", nil, 404)
	call(reader, second, "GET", separate+"/a/preview", nil, 200)
	call(reader, "", "GET", personal+"/a/preview", nil, 200)
	sent = issue(owner, team)
	run("UPDATE account_projects SET revision=revision+1 WHERE account=?", team)
	call(reader, team, "GET", sent+"/a/preview", nil, 404)
	f.now = f.now.Add(time.Hour)
	call(reader, second, "GET", separate+"/a/preview", nil, 404)
	for _, table := range []string{"account_reviews", "review_pages", "organisation_review_senders"} {
		var count int
		if err := f.s.db.QueryRow(fmt.Sprintf("SELECT count(*) FROM %s", table)).Scan(&count); err != nil || count != 0 {
			t.Fatal(table, count, err)
		}
	}
}
