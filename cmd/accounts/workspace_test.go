package main

import (
	"database/sql"
	"path/filepath"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/accounts"
)

func TestPrivateWorkspaceRoleCommand(t *testing.T) {
	dir := t.TempDir()
	id := strings.Repeat("a", 32)
	if setWorkspaceRole(dir, id, "owner") == nil {
		t.Fatal("created empty account DB")
	}
	db, err := sql.Open("sqlite", filepath.Join(dir, "accounts.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err = accounts.New(db, outbox(dir), nil); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("INSERT INTO accounts(id,email) VALUES(?,?)", id, "test@example.test"); err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct{ id, role string }{{"", "owner"}, {strings.Repeat("b", 32), "owner"}, {id, ""}, {id, "admin"}} {
		if setWorkspaceRole(dir, c.id, c.role) == nil {
			t.Fatal("invalid change accepted")
		}
	}
	for _, role := range []string{"reviewer", "editor", "brand-manager", "revoked", "owner"} {
		if err = setWorkspaceRole(dir, id, role); err != nil {
			t.Fatal(err)
		}
		var got string
		if err = db.QueryRow("SELECT CASE WHEN revoked=1 THEN 'revoked' ELSE role END FROM workspace_memberships WHERE account=?", id).Scan(&got); err != nil || got != role {
			t.Fatal(err, role, got)
		}
	}
}
