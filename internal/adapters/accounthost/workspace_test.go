package accounthost

import (
	"path/filepath"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/adapters/accounts"
	"github.com/elcomware/verso/internal/infrastructure/database"
)

func TestPrivateWorkspaceRoleCommand(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "private")
	id := strings.Repeat("a", 32)
	if database.SetWorkspaceRole(dir, id, "owner") == nil {
		t.Fatal("created empty account DB")
	}
	db, err := database.OpenAccounts(dir, false)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err = accounts.New(db, nil); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("INSERT INTO accounts(id,email) VALUES(?,?)", id, "test@example.test"); err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct{ id, role string }{{"", "owner"}, {strings.Repeat("b", 32), "owner"}, {id, ""}, {id, "admin"}} {
		if database.SetWorkspaceRole(dir, c.id, c.role) == nil {
			t.Fatal("invalid change accepted")
		}
	}
	for _, role := range []string{"reviewer", "editor", "brand-manager", "revoked", "owner"} {
		if err = database.SetWorkspaceRole(dir, id, role); err != nil {
			t.Fatal(err)
		}
		var got string
		if err = db.QueryRow("SELECT CASE WHEN revoked=1 THEN 'revoked' ELSE role END FROM workspace_memberships WHERE account=?", id).Scan(&got); err != nil || got != role {
			t.Fatal(err, role, got)
		}
	}
}
