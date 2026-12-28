package accounts

import (
	"database/sql"
	"net/http/httptest"
	"testing"

	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
)

func TestWorkspaceInitialMigrationDoesNotRestoreRevokedMembers(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	defer db.Close()
	if _, err = db.Exec(`CREATE TABLE accounts(id TEXT PRIMARY KEY);
 CREATE TABLE account_reviews(owner TEXT,recipient TEXT);
 INSERT INTO accounts VALUES('older')`); err != nil {
		t.Fatal(err)
	}
	if err = migrations.SQLiteMemberships(db); err != nil {
		t.Fatal(err)
	}
	s := &service{db: db}
	check := func(id, role string) {
		t.Helper()
		got, err := s.membership(t.Context(), id)
		if err != nil || got.Role != role || got.ID != id || got.Allows("projects.sync") {
			t.Fatal(id, role, got, err)
		}
	}
	check("older", "owner")
	if _, err = db.Exec(`INSERT INTO accounts VALUES('newer'),('third');
 DELETE FROM workspace_memberships WHERE account='older';
 UPDATE workspace_memberships SET revoked=1 WHERE account='newer'`); err != nil {
		t.Fatal(err)
	}
	if err = migrations.SQLiteMemberships(db); err != nil {
		t.Fatal(err)
	}
	check("older", "revoked")
	check("newer", "revoked")
	check("third", "owner")
	check("missing", "revoked")
}

func TestWorkspaceCloudPermissions(t *testing.T) {
	f := setup(t)
	alice := f.login(f.owner, "one")
	bob := f.login("second@example.test", "two")
	if alice.Workspace.ID != alice.AccountID || alice.Workspace.Role != "owner" || alice.Workspace.Allows("reviews.share") {
		t.Fatal(alice.Workspace)
	}
	if err := ConfigureAccess(f.s, 3, true); err != nil {
		t.Fatal(err)
	}
	change := func(role string, revoked bool) {
		t.Helper()
		if _, err := f.s.db.Exec("UPDATE workspace_memberships SET role=?,revoked=? WHERE account=?", role, revoked, alice.AccountID); err != nil {
			t.Fatal(err)
		}
	}
	check := func(user status, method, path string, want int) {
		t.Helper()
		req := httptest.NewRequest(method, "/v1/"+path, nil)
		req.Header.Set("Authorization", "Bearer "+user.Token)
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("%s %s got %d want %d", method, path, w.Code, want)
		}
	}
	check(status{}, "GET", "workspace", 401)
	change("editor", false)
	check(alice, "GET", "projects", 200)
	check(alice, "DELETE", "projects/sample", 403)
	change("reviewer", false)
	for _, path := range []string{"projects", "projects/sample", "projects/sample/versions", "projects/sample/sources/audio/0", "legacy-marks", "collection"} {
		check(alice, "GET", path, 403)
	}
	check(alice, "PUT", "projects/sample", 403)
	check(alice, "PUT", "projects/sample/sources/audio/0", 403)
	check(alice, "GET", "reviews", 200)
	check(alice, "POST", "reviews", 403)
	change("owner", true)
	check(alice, "GET", "workspace", 200)
	check(alice, "GET", "projects", 403)
	check(alice, "GET", "reviews", 403)
	if role := f.call("me", alice.Token, "", 200).Workspace; role.Role != "revoked" || len(role.Actions) != 0 {
		t.Fatal(role)
	}
	check(bob, "GET", "projects", 200)
	check(bob, "GET", "reviews", 200)
	change("owner", false)
	check(alice, "GET", "projects", 200)
}

func TestUpgradePreservesWorkspaceRevocations(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if _, err = db.Exec(`CREATE TABLE accounts(id TEXT PRIMARY KEY);
 CREATE TABLE account_reviews(owner TEXT,recipient TEXT);
 CREATE TABLE workspace_memberships(account TEXT PRIMARY KEY, role TEXT CHECK(role IN ('owner','editor','reviewer')),revoked INTEGER);
 INSERT INTO accounts VALUES ('editor'),('gone'),('removed');
 INSERT INTO workspace_memberships VALUES ('editor','editor',0),('gone','owner',1);
 CREATE TRIGGER personal_workspace AFTER INSERT ON accounts BEGIN INSERT INTO workspace_memberships VALUES(NEW.id,'owner',0); END;`); err != nil {
		t.Fatal(err)
	}
	if err = migrations.SQLiteMemberships(db); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("INSERT INTO accounts VALUES ('new'); UPDATE workspace_memberships SET role='brand-manager' WHERE account='editor' AND role='editor'"); err != nil {
		t.Fatal(err)
	}
	if err = migrations.SQLiteMemberships(db); err != nil {
		t.Fatal(err)
	}
	s := service{db: db}
	for id, role := range map[string]string{"editor": "brand-manager", "gone": "revoked", "removed": "revoked", "new": "owner"} {
		if got, err := s.membership(t.Context(), id); err != nil || got.Role != role {
			t.Fatal(id, got, err)
		}
	}
}
