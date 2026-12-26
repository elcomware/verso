package main

import (
	"database/sql"
	"errors"
	"os"
	"path/filepath"
	"regexp"
)

// A local operator may restrict or reinstate an existing personal workspace.
// This command cannot create accounts, enrol another user or modify billing.
func setWorkspaceRole(dir, id, role string) error {
	if !regexp.MustCompile("^[a-f0-9]{32}$").MatchString(id) {
		return errors.New("specify the workspace account ID (32 lowercase hexadecimal digits)")
	}
	switch role {
	case "owner", "editor", "brand-manager", "reviewer", "revoked":
	default:
		return errors.New("specify a workspace role of owner, editor, brand-manager, reviewer or revoked")
	}
	path := filepath.Join(dir, "accounts.db")
	if info, err := os.Lstat(path); err != nil || !info.Mode().IsRegular() {
		return errors.New("an existing account database is required")
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return err
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if _, err = db.Exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000"); err != nil {
		return err
	}
	res, err := db.Exec(`UPDATE workspace_memberships
 SET role=CASE WHEN ?='revoked' THEN role ELSE ? END, revoked=?
 WHERE account=? AND EXISTS (SELECT 1 FROM accounts WHERE id=?)`, role, role, role == "revoked", id, id)
	if err != nil {
		return err
	}
	if count, err := res.RowsAffected(); err != nil || count != 1 {
		return errors.New("no matching workspace")
	}
	return nil
}
