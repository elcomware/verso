package database

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
)

func TestAccountFactoryKeepsGoogleFixtureSeparate(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "private #1")
	id := strings.Repeat("a", 32)
	live, err := OpenAccounts(dir, false)
	if err != nil {
		t.Fatal(err)
	}
	defer live.Close()
	if err = migrations.SQLiteAccounts(live); err != nil {
		t.Fatal(err)
	}
	if _, err = live.Exec("INSERT INTO accounts(id,email) VALUES(?,?)", id, "user@example.test"); err != nil {
		t.Fatal(err)
	}
	fixture, err := OpenAccounts(dir, true)
	if err != nil {
		t.Fatal(err)
	}
	defer fixture.Close()
	if err = migrations.SQLiteAccounts(fixture); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"accounts.db", "google-local-test.db"} {
		if info, err := os.Stat(filepath.Join(dir, name)); err != nil || !info.Mode().IsRegular() {
			t.Fatal(name, err)
		}
	}
	if role, err := WorkspaceRole(t.Context(), live, id); err != nil || role != "owner" {
		t.Fatal(role, err)
	}
	if role, err := WorkspaceRole(t.Context(), fixture, id); err != nil || role != "" {
		t.Fatal(role, err)
	}
	var annualTables int
	if err = live.QueryRow("SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('annual_grants','annual_events')").Scan(&annualTables); err != nil || annualTables != 0 {
		t.Fatal(annualTables, err)
	}
	if err = SetWorkspaceRole(dir, id, "revoked"); err != nil {
		t.Fatal(err)
	}
	if err = migrations.SQLiteAccounts(live); err != nil {
		t.Fatal(err)
	}
	if role, err := WorkspaceRole(t.Context(), live, id); err != nil || role != "" {
		t.Fatal("lost revocation", role, err)
	}
}

func TestAccountConnectionSettingsSurviveReconnect(t *testing.T) {
	db, err := OpenAccounts(filepath.Join(t.TempDir(), "private"), false)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if db.Stats().MaxOpenConnections != 1 {
		t.Fatal("account writes must remain serialized")
	}
	db.SetMaxIdleConns(0)
	for pragma, want := range map[string]string{"foreign_keys": "1", "busy_timeout": "3000", "journal_mode": "wal"} {
		var got string
		if err = db.QueryRow("PRAGMA " + pragma).Scan(&got); err != nil || got != want {
			t.Fatal(pragma, got, err)
		}
	}
}

func TestAccountFactoryRejectsSharedOrLinkedPaths(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("requires Unix file modes")
	}
	dir := filepath.Join(t.TempDir(), "shared")
	if err := os.Mkdir(dir, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(dir, 0755); err != nil {
		t.Fatal(err)
	}
	if db, err := OpenAccounts(dir, false); err == nil {
		db.Close()
		t.Fatal("accepted shared directory")
	}
	if err := os.Chmod(dir, 0700); err != nil {
		t.Fatal(err)
	}
	if err := SetWorkspaceRole(dir, strings.Repeat("a", 32), "editor"); err == nil {
		t.Fatal("no database to edit")
	}
	if _, err := os.Stat(filepath.Join(dir, accountFile)); !os.IsNotExist(err) {
		t.Fatal("role command created a database", err)
	}
	live, err := OpenAccounts(dir, false)
	if err != nil {
		t.Fatal(err)
	}
	defer live.Close()
	if err = os.Symlink(filepath.Join(dir, accountFile), filepath.Join(dir, googleLocalFile)); err != nil {
		t.Fatal(err)
	}
	if db, err := OpenAccounts(dir, true); err == nil {
		db.Close()
		t.Fatal("followed symlink from fixture to operator database")
	}
}
