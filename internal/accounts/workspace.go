package accounts

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"github.com/elcomware/social-studio/internal/projectsync"
)

// The initial private pilot has one personal workspace per account. Create
// exactly one owner row for new verified accounts. Backfill pre-pilot users
// only on the initial migration, never regrant a removed row on restart.
func initMemberships(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var exists bool
	if err = tx.QueryRow("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='workspace_memberships')").Scan(&exists); err != nil {
		return err
	}
	if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS workspace_memberships(
 account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 role TEXT NOT NULL DEFAULT 'owner' CHECK(role IN ('owner','editor','reviewer')),
 revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1)));
 CREATE TRIGGER IF NOT EXISTS personal_workspace AFTER INSERT ON accounts
 BEGIN INSERT INTO workspace_memberships(account) VALUES(NEW.id); END;
 CREATE TRIGGER IF NOT EXISTS revoke_workspace_reviews AFTER UPDATE ON workspace_memberships
 WHEN NEW.revoked=1 OR NEW.role='reviewer'
 BEGIN
 DELETE FROM account_reviews WHERE owner=NEW.account OR (NEW.revoked=1 AND recipient=NEW.account);
 END;
 CREATE TRIGGER IF NOT EXISTS remove_workspace_reviews AFTER DELETE ON workspace_memberships
 BEGIN DELETE FROM account_reviews WHERE owner=OLD.account OR recipient=OLD.account; END;`); err != nil {
		return err
	}
	if !exists {
		if _, err = tx.Exec("INSERT INTO workspace_memberships(account) SELECT id FROM accounts"); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *service) membership(ctx context.Context, account string) (projectsync.Workspace, error) {
	var role string
	err := s.db.QueryRowContext(ctx, "SELECT role FROM workspace_memberships WHERE account=? AND revoked=0", account).Scan(&role)
	if errors.Is(err, sql.ErrNoRows) {
		err = nil
	}
	return projectsync.Membership(account, role, s.projectSync), err
}

func cloudAction(method, path string) string {
	if path == "/v1/reviews" || strings.HasPrefix(path, "/v1/reviews/") {
		if method == "GET" {
			return "reviews.read"
		}
		return "reviews.share"
	}
	parts := strings.Split(strings.TrimPrefix(path, "/v1/"), "/")
	if len(parts) >= 3 {
		switch parts[2] {
		case "sources":
			return projectsync.ResourceAction(method, "project-sources")
		case "versions":
			return "revisions.read"
		}
	}
	return projectsync.ResourceAction(method, "projects")
}
