package database

import (
	"context"
	"database/sql"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	_ "modernc.org/sqlite"
)

const accountFile = "accounts.db"
const googleLocalFile = "google-local-test.db"

// OpenAccounts selects the operator database or the isolated Google test
// database. The account service applies its schema only after validating
// the configured archive and owner. Callers own the returned pool.
func OpenAccounts(dir string, googleLocal bool) (*sql.DB, error) {
	name := accountFile
	if googleLocal {
		name = googleLocalFile
	}
	return accountConnection(dir, name, false)
}

func accountConnection(dir, name string, existing bool) (*sql.DB, error) {
	if dir == "" {
		return nil, errors.New("specify -data for account storage")
	}
	if !existing {
		if err := os.MkdirAll(dir, 0700); err != nil {
			return nil, err
		}
	}
	info, err := os.Lstat(dir)
	if err != nil || !info.IsDir() || info.Mode().Perm()&0077 != 0 {
		return nil, errors.New("use a private account directory with mode 0700")
	}
	path, err := filepath.Abs(filepath.Join(dir, name))
	if err != nil {
		return nil, err
	}
	info, err = os.Lstat(path)
	if (err == nil && !info.Mode().IsRegular()) || (err != nil && (existing || !os.IsNotExist(err))) {
		return nil, errors.New("an existing regular account database is required")
	}
	// Use SQLite URI mode=rw for role changes so a missing account file can
	// never be recreated. Apply connection-local pragmas on every reconnect.
	path = filepath.ToSlash(path)
	if !strings.HasPrefix(path, "/") {
		path = "/" + path
	}
	uri := url.URL{Scheme: "file", Path: path}
	options := url.Values{"_pragma": {"foreign_keys(ON)", "busy_timeout(3000)"}}
	if existing {
		options.Set("mode", "rw")
	} else {
		options.Add("_pragma", "journal_mode(WAL)")
	}
	uri.RawQuery = options.Encode()
	db, err := sql.Open(SQLite, uri.String())
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if err := db.Ping(); err != nil {
		_ = db.Close()
		return nil, err
	}
	return db, nil
}

// WorkspaceRole returns an empty role for removed or revoked memberships.
func WorkspaceRole(ctx context.Context, db *sql.DB, account string) (string, error) {
	var role string
	err := db.QueryRowContext(ctx, "SELECT role FROM workspace_memberships WHERE account=? AND revoked=0", account).Scan(&role)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return role, err
}

// SetWorkspaceRole lets a local operator change an existing personal workspace.
// This command cannot create accounts, enrol another user or modify billing.
func SetWorkspaceRole(dir, id, role string) error {
	if !regexp.MustCompile("^[a-f0-9]{32}$").MatchString(id) {
		return errors.New("specify the workspace account ID (32 lowercase hexadecimal digits)")
	}
	switch role {
	case "owner", "editor", "brand-manager", "reviewer", "revoked":
	default:
		return errors.New("specify a workspace role of owner, editor, brand-manager, reviewer or revoked")
	}
	db, err := accountConnection(dir, accountFile, true)
	if err != nil {
		return err
	}
	defer db.Close()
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
