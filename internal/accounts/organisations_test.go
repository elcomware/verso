package accounts

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
)

func TestOrganisationBoundaries(t *testing.T) {
	f := setup(t)
	f.s.projectSync = true
	if _, err := f.s.db.Exec("PRAGMA foreign_keys=ON"); err != nil {
		t.Fatal(err)
	}
	owner := f.login(f.owner, "Linux")
	editor := f.login("editor@example.org", "phone")
	call := func(who status, method, path, body string, revision, want int) []byte {
		t.Helper()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+who.Token)
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("If-Match", fmt.Sprint(revision))
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("%s %s got %d want %d %s", method, path, w.Code, want, w.Body.String())
		}
		return w.Body.Bytes()
	}
	command := func(who status, path, body string, want int) projectsync.Directory {
		t.Helper()
		raw := call(who, "POST", "/v1/organisations/"+path, body, 0, want)
		var result projectsync.Directory
		if err := json.Unmarshal(raw, &result); err != nil {
			t.Fatal(err)
		}
		return result
	}
	create := func(name string, want int) string {
		return command(owner, "create", fmt.Sprintf(`{"name":%q,"locale":"fr","zone":"Africa/Lome"}`, name), want).Created
	}
	a, b := create("XYZ", 200), create("123", 200)
	if !validTeamID(a) || a == b {
		t.Fatal(a, b)
	}
	create("xyz", 409)
	create(" ", 400)
	prefix := func(id string) string { return "/organisations/" + id + "/v1/" }
	url := func(id string) string { return prefix(id) + "projects/shared" }
	member := fmt.Sprintf(`{"id":%q,"email":%q,"role":"editor"}`, a, editor.Email)
	who := fmt.Sprintf(`{"id":%q}`, a)
	command(owner, "invite", member, 200)
	call(editor, "GET", url(a), "", 0, 403)
	call(editor, "GET", "/v1/organisations/members/"+a, "", 0, 403)
	command(editor, "accept", who, 200)
	command(editor, "accept", who, 403)
	command(editor, "invite", strings.Replace(member, editor.Email, owner.Email, 1), 409)
	call(editor, "GET", url(b), "", 0, 403)
	call(editor, "GET", prefix(a)+"reviews", "", 0, 200)
	call(editor, "GET", prefix(a)+"collection", "", 0, 400)
	call(owner, "GET", prefix(a)+"projects", "", 0, 200)
	save := func(person status, id, name string, rev int) {
		doc := project.Project{ID: "shared", Name: name, Schema: 2, Locale: "fr", Format: "portrait", Pages: []project.Page{{ID: "p1", Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver"}}}
		raw, _ := json.Marshal(doc)
		call(person, "PUT", url(id), string(raw), rev, 200)
	}
	save(owner, a, "XYZ", 0)
	save(owner, b, "123", 0)
	save(editor, a, "Edited", 1)
	if got := call(owner, "GET", url(b), "", 0, 200); !strings.Contains(string(got), `"name":"123"`) {
		t.Fatal(string(got))
	}
	call(owner, "GET", "/v1/projects/shared", "", 0, 404)
	raw := call(owner, "GET", url(a)+"/versions", "", 0, 200)
	var versions []projectsync.Version
	if json.Unmarshal(raw, &versions) != nil || len(versions) != 2 || versions[0].Author != editor.Email || versions[1].Author != owner.Email {
		t.Fatal(string(raw))
	}
	call(editor, "DELETE", url(a), "", 2, 403)
	command(owner, "role", strings.Replace(member, `"role":"editor"`, `"role":"reviewer"`, 1), 200)
	call(editor, "GET", url(a), "", 0, 403)
	command(owner, "remove", fmt.Sprintf(`{"id":%q,"email":%q}`, a, editor.Email), 200)
	if got := call(editor, "GET", prefix(a)+"workspace", "", 0, 200); !strings.Contains(string(got), `"role":"revoked"`) {
		t.Fatal(string(got))
	}
	if got := call(owner, "GET", url(a), "", 0, 200); !strings.Contains(string(got), "Edited") {
		t.Fatal(string(got))
	}
	if _, err := f.s.db.Exec("UPDATE workspace_memberships SET revoked=1 WHERE account=?", owner.AccountID); err != nil {
		t.Fatal(err)
	}
	call(owner, "GET", url(a), "", 0, 403)
	call(owner, "GET", "/v1/organisations", "", 0, 403)
}

func TestOrganisationProjectMigration(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE accounts(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL);
 CREATE TABLE account_projects(account TEXT NOT NULL REFERENCES accounts(id),id TEXT NOT NULL,revision INTEGER NOT NULL,document BLOB,PRIMARY KEY(account,id));` + revisionSchema + sourceSchema + personalReviewSchema + `
 INSERT INTO accounts VALUES('a','a@example.test'),('b','b@example.test');
 INSERT INTO account_projects VALUES('a','p',1,'{"updated":"2026-01-01"}');
 UPDATE account_projects SET revision=2,document='{"updated":"2026-02-01"}';
 INSERT INTO account_reviews VALUES('r','a','b','p',2,'Current',100,200);
 INSERT INTO review_pages VALUES('r','p',0,x'01',NULL);
 INSERT INTO source_pieces VALUES('a','p','slot',0,'{}',x'ff',x'');`)
	if err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := initOrganisations(db); err != nil {
			t.Fatal(err)
		}
		for _, table := range []string{"account_projects", "account_versions", "account_reviews", "review_pages", "source_pieces"} {
			var count int
			if err := db.QueryRowContext(context.Background(), "SELECT COUNT(*) FROM "+table).Scan(&count); err != nil || count != 1 {
				t.Fatal(table, count, err)
			}
		}
	}
	var on bool
	if err := db.QueryRow("PRAGMA foreign_keys").Scan(&on); err != nil || !on {
		t.Fatal("FK mode", on, err)
	}
	if _, err := db.Exec("UPDATE account_projects SET revision=3,document=NULL"); err != nil {
		t.Fatal(err)
	}
	var n int
	if err := db.QueryRow("SELECT (SELECT COUNT(*) FROM account_reviews)+(SELECT COUNT(*) FROM source_pieces)+(SELECT COUNT(*) FROM account_versions)").Scan(&n); err != nil || n != 0 {
		t.Fatal("dependent cleanup", n, err)
	}
}
