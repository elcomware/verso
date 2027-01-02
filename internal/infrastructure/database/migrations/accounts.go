package migrations

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"github.com/elcomware/verso/internal/domain/project"
)

// SQLiteAccounts upgrades the account host before accepting any requests.
// Keep organisation migration ahead of membership triggers and source moves.
func SQLiteAccounts(db *sql.DB) error {
	if _, err := db.Exec(accountSchema); err != nil {
		return err
	}
	if err := initOrganisations(db); err != nil {
		return err
	}
	if _, err := db.Exec(preferenceSchema); err != nil {
		return err
	}
	if err := SQLiteMemberships(db); err != nil {
		return err
	}
	if err := migrateSources(db); err != nil {
		return err
	}
	_, err := db.Exec(policySchema)
	return err
}

// SQLiteAnnual is called only after validating the optional annual sandbox.
func SQLiteAnnual(db *sql.DB) error {
	_, err := db.Exec(annualSchema + eventSchema)
	return err
}

const accountSchema = `
 CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS google_identities(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, subject TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS private_pack_grants(account TEXT PRIMARY KEY REFERENCES accounts(id), until INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(digest BLOB PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), device TEXT NOT NULL, until INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS account_sessions ON sessions(account,until);
 CREATE INDEX IF NOT EXISTS session_lifetime ON sessions(until);

 CREATE TABLE IF NOT EXISTS grants(scope TEXT NOT NULL, account TEXT NOT NULL REFERENCES accounts(id), reference TEXT NOT NULL, PRIMARY KEY(scope,account), UNIQUE(scope,reference));`

const preferenceSchema = `CREATE TABLE IF NOT EXISTS account_preferences(
 account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 workspace TEXT NOT NULL REFERENCES project_spaces(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL CHECK(revision>0), payload BLOB NOT NULL,
 PRIMARY KEY(account,workspace))`

const policySchema = `CREATE TABLE IF NOT EXISTS plan_revisions(
 version INTEGER PRIMARY KEY, actor TEXT NOT NULL, published TEXT NOT NULL,
 restored INTEGER NOT NULL, changes TEXT NOT NULL, snapshot TEXT NOT NULL);`

// Keep the approved purchase mapping with the licence reference. Editing
// the catalogue cannot reassign a previously sold licence to another pack.
const annualSchema = `CREATE TABLE IF NOT EXISTS annual_grants(
 account TEXT NOT NULL REFERENCES accounts(id),slot TEXT NOT NULL,offer TEXT NOT NULL,
 product TEXT NOT NULL,reference TEXT NOT NULL,terms TEXT NOT NULL,
 PRIMARY KEY(account,slot),UNIQUE(product,reference));`

// Never retain the payload. It can include customer details and keys.
// Receipt order tracks local reconciliation, not the order of purchases.
const eventSchema = `CREATE TABLE IF NOT EXISTS annual_events(
 seq INTEGER PRIMARY KEY, product TEXT NOT NULL, event_id TEXT NOT NULL,
 reference TEXT NOT NULL, kind TEXT NOT NULL, checked_at INTEGER NOT NULL,
 outcome TEXT NOT NULL, paid_until INTEGER, UNIQUE(product,event_id));
 CREATE INDEX IF NOT EXISTS annual_event_scope ON annual_events(product,reference,seq);`

// Keep the old document in the same transaction as its replacement. Existing
// databases need no rewrite. Their first replacement archives the prior head.
// Deleting a project also deletes its history, including embedded photographs.
const revisionSchema = `
 CREATE TABLE IF NOT EXISTS account_versions(
 account TEXT NOT NULL,project TEXT NOT NULL,revision INTEGER NOT NULL,updated TEXT NOT NULL,document BLOB NOT NULL,
 PRIMARY KEY(account,project,revision),
 FOREIGN KEY(account,project) REFERENCES account_projects(account,id) ON DELETE CASCADE);
 CREATE TRIGGER IF NOT EXISTS archive_project_revision BEFORE UPDATE OF document ON account_projects
 WHEN OLD.document IS NOT NULL AND NEW.document IS NOT NULL AND NEW.revision>OLD.revision
 BEGIN
  INSERT INTO account_versions VALUES(OLD.account,OLD.id,OLD.revision,
   json_extract(CAST(OLD.document AS TEXT),'$.updated'),OLD.document);
 END;
 CREATE TRIGGER IF NOT EXISTS erase_project_history AFTER UPDATE OF document ON account_projects
 WHEN NEW.document IS NULL
 BEGIN
  DELETE FROM account_versions WHERE account=OLD.account AND project=OLD.id;
 END;`

const personalReviewSchema = `
 CREATE TABLE IF NOT EXISTS account_reviews(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, recipient TEXT NOT NULL REFERENCES accounts(id),
 project TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL,
 created INTEGER NOT NULL, expires INTEGER NOT NULL,
 FOREIGN KEY(owner,project) REFERENCES account_projects(account,id) ON DELETE CASCADE);
 CREATE INDEX IF NOT EXISTS reviews_sent ON account_reviews(owner,project);
 CREATE INDEX IF NOT EXISTS reviews_received ON account_reviews(recipient);
 CREATE INDEX IF NOT EXISTS reviews_expiry ON account_reviews(expires);
 CREATE TABLE IF NOT EXISTS review_pages(
 review TEXT NOT NULL REFERENCES account_reviews(id) ON DELETE CASCADE,
 page TEXT NOT NULL, position INTEGER NOT NULL, preview BLOB NOT NULL, original BLOB,
 PRIMARY KEY(review,page));
 CREATE TRIGGER IF NOT EXISTS discard_review_pages AFTER DELETE ON account_reviews
 BEGIN DELETE FROM review_pages WHERE review=OLD.id; END;
 CREATE TRIGGER IF NOT EXISTS invalidate_reviews AFTER UPDATE OF document,revision ON account_projects
 WHEN NEW.document IS NULL OR NEW.revision<>OLD.revision
 BEGIN DELETE FROM account_reviews WHERE owner=OLD.account AND project=OLD.id; END;
 CREATE TRIGGER IF NOT EXISTS erase_reviews AFTER DELETE ON account_projects
 BEGIN DELETE FROM account_reviews WHERE owner=OLD.account AND project=OLD.id; END;`

// account_reviews.owner is the project space. Store the individual sender
// separately so neither a colleague nor another tenant can reuse an invitation.
// Removing or changing either membership permanently revokes the old grant.
const reviewSchema = personalReviewSchema + `
 CREATE TABLE IF NOT EXISTS organisation_review_senders(
 review TEXT PRIMARY KEY REFERENCES account_reviews(id) ON DELETE CASCADE,
 sender TEXT NOT NULL REFERENCES accounts(id));
 CREATE INDEX IF NOT EXISTS reviews_by_sender ON organisation_review_senders(sender);
 CREATE TRIGGER IF NOT EXISTS discard_review_sender AFTER DELETE ON account_reviews
 BEGIN DELETE FROM organisation_review_senders WHERE review=OLD.id; END;
 CREATE TRIGGER IF NOT EXISTS remove_member_reviews AFTER DELETE ON organisation_members
 BEGIN DELETE FROM account_reviews WHERE owner=OLD.organisation AND (recipient=OLD.account OR
 id IN (SELECT review FROM organisation_review_senders WHERE sender=OLD.account)); END;
 CREATE TRIGGER IF NOT EXISTS change_member_reviews AFTER UPDATE ON organisation_members
 WHEN OLD.role<>NEW.role OR OLD.pending<>NEW.pending OR OLD.account<>NEW.account OR OLD.organisation<>NEW.organisation
 BEGIN DELETE FROM account_reviews WHERE owner=OLD.organisation AND (recipient=OLD.account OR
 id IN (SELECT review FROM organisation_review_senders WHERE sender=OLD.account)); END;`

const tenantSchema = `
CREATE TABLE IF NOT EXISTS organisations(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id),
 name TEXT NOT NULL, locale TEXT NOT NULL, zone TEXT NOT NULL, UNIQUE(owner,name COLLATE NOCASE));
CREATE TABLE IF NOT EXISTS organisation_members(
 organisation TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role IN ('owner','editor','reviewer','brand-manager')),
 pending INTEGER NOT NULL CHECK(pending IN (0,1)), PRIMARY KEY(organisation,account));
CREATE INDEX IF NOT EXISTS organisation_access ON organisation_members(account,pending);
CREATE TABLE IF NOT EXISTS project_spaces(id TEXT PRIMARY KEY,kind TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS personal_root AFTER INSERT ON accounts
 BEGIN INSERT INTO project_spaces VALUES(NEW.id,'personal'); END;
CREATE TRIGGER IF NOT EXISTS organisation_root AFTER INSERT ON organisations
 BEGIN INSERT INTO project_spaces VALUES(NEW.id,'organisation');
 INSERT INTO organisation_members(organisation,account,role,pending) VALUES(NEW.id,NEW.owner,'owner',0); END;
INSERT OR IGNORE INTO project_spaces SELECT id,'personal' FROM accounts;`
const projectSchema = `CREATE TABLE IF NOT EXISTS account_projects(
 account TEXT NOT NULL REFERENCES project_spaces(id), id TEXT NOT NULL, revision INTEGER NOT NULL,
 document BLOB, PRIMARY KEY(account,id));`

// Rebuild only the parent table on an older pilot host. Keep every child,
// revision, media reference and review. The accounts table remains people only.
// SQLite PRAGMAs are connection-local. Perform this before serving any request.
func initOrganisations(db *sql.DB) error {
	ctx := context.Background()
	conn, err := db.Conn(ctx)
	if err != nil {
		return err
	}
	defer conn.Close()
	var old, foreign bool
	if err = conn.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM pragma_foreign_key_list('account_projects') WHERE "table"='accounts')`).Scan(&old); err != nil {
		return err
	}
	if old {
		if err = conn.QueryRowContext(ctx, "PRAGMA foreign_keys").Scan(&foreign); err != nil {
			return err
		}
		if foreign {
			if _, err = conn.ExecContext(ctx, "PRAGMA foreign_keys=OFF"); err != nil {
				return err
			}
			defer conn.ExecContext(ctx, "PRAGMA foreign_keys=ON")
		}
	}
	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, tenantSchema); err != nil {
		return err
	}
	// Legacy invitations retain their original policy until explicitly renewed.
	// This migration is idempotent, and existing active members gain no new
	// capabilities. Replace the old positional owner trigger before adding a column.
	var inviteUntil bool
	if err = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM pragma_table_info('organisation_members') WHERE name='invite_until')").Scan(&inviteUntil); err != nil {
		return err
	}
	if !inviteUntil {
		if _, err = tx.ExecContext(ctx, `DROP TRIGGER IF EXISTS organisation_root;
 ALTER TABLE organisation_members ADD COLUMN invite_until INTEGER NOT NULL DEFAULT 0 CHECK(invite_until>=0);
 CREATE TRIGGER organisation_root AFTER INSERT ON organisations
 BEGIN INSERT INTO project_spaces VALUES(NEW.id,'organisation');
 INSERT INTO organisation_members(organisation,account,role,pending) VALUES(NEW.id,NEW.owner,'owner',0); END;`); err != nil {
			return err
		}
	}
	if old {
		if _, err = tx.ExecContext(ctx, strings.Replace(projectSchema, "account_projects", "migrate_project_spaces", 1)+`
 INSERT INTO migrate_project_spaces SELECT account,id,revision,document FROM account_projects;
 DROP TABLE account_projects;
 ALTER TABLE migrate_project_spaces RENAME TO account_projects;`); err != nil {
			return err
		}
	}
	if _, err = tx.ExecContext(ctx, projectSchema+sourceSchema+revisionSchema+reviewSchema+`
 CREATE TABLE IF NOT EXISTS organisation_authors(
 organisation TEXT NOT NULL, project TEXT NOT NULL, revision INTEGER NOT NULL, author TEXT NOT NULL REFERENCES accounts(id),
 PRIMARY KEY(organisation,project,revision),FOREIGN KEY(organisation,project) REFERENCES account_projects(account,id) ON DELETE CASCADE);
 CREATE TRIGGER IF NOT EXISTS erase_project_authors AFTER UPDATE OF document ON account_projects
 WHEN NEW.document IS NULL BEGIN DELETE FROM organisation_authors WHERE organisation=OLD.account AND project=OLD.id; END;`); err != nil {
		return err
	}
	if old {
		var invalid bool
		if err = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM pragma_foreign_key_check)").Scan(&invalid); err != nil {
			return err
		}
		if invalid {
			return errors.New("could not preserve project relationships")
		}
	}
	return tx.Commit()
}

// SQLiteMemberships upgrades one personal workspace per account. Create
// exactly one owner row for new verified accounts. Backfill pre-pilot users
// only on the initial migration, never regrant a removed row on restart.
func SQLiteMemberships(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var exists bool
	if err = tx.QueryRow("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='workspace_memberships')").Scan(&exists); err != nil {
		return err
	}
	// Upgrade the original pilot constraint without repopulating removed members.
	var upgrade bool
	if exists {
		if err = tx.QueryRow("SELECT instr(sql, 'brand-manager')=0 FROM sqlite_master WHERE type='table' AND name='workspace_memberships'").Scan(&upgrade); err != nil {
			return err
		}
		if upgrade {
			if _, err = tx.Exec(`DROP TRIGGER IF EXISTS personal_workspace;
    DROP TRIGGER IF EXISTS revoke_workspace_reviews;
    DROP TRIGGER IF EXISTS remove_workspace_reviews;
    ALTER TABLE workspace_memberships RENAME TO old_personal_memberships`); err != nil {
				return err
			}
		}
	}
	if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS workspace_memberships(
 account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 role TEXT NOT NULL DEFAULT 'owner' CHECK(role IN ('owner','editor','reviewer','brand-manager')),
 revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1)));
 CREATE TRIGGER IF NOT EXISTS personal_workspace AFTER INSERT ON accounts
 BEGIN INSERT INTO workspace_memberships(account) VALUES(NEW.id); END;
 CREATE TRIGGER IF NOT EXISTS revoke_workspace_reviews AFTER UPDATE ON workspace_memberships
 WHEN NEW.revoked=1 OR NEW.role IN ('reviewer','brand-manager')
 BEGIN
 DELETE FROM account_reviews WHERE owner=NEW.account OR (NEW.revoked=1 AND recipient=NEW.account);
 END;
 CREATE TRIGGER IF NOT EXISTS remove_workspace_reviews AFTER DELETE ON workspace_memberships
 BEGIN DELETE FROM account_reviews WHERE owner=OLD.account OR recipient=OLD.account; END;`); err != nil {
		return err
	}
	if upgrade {
		if _, err = tx.Exec(`INSERT INTO workspace_memberships(account,role,revoked)
   SELECT account,role,revoked FROM old_personal_memberships;
   DROP TABLE old_personal_memberships`); err != nil {
			return err
		}
	}
	if !exists {
		if _, err = tx.Exec("INSERT INTO workspace_memberships(account) SELECT id FROM accounts"); err != nil {
			return err
		}
	}
	return tx.Commit()
}

const sourceSchema = `
 CREATE TABLE IF NOT EXISTS source_mixes(
 account TEXT NOT NULL,project TEXT NOT NULL,version TEXT NOT NULL,
 PRIMARY KEY(account,project),
 FOREIGN KEY(account,project) REFERENCES account_projects(account,id) ON DELETE CASCADE);
 CREATE TRIGGER IF NOT EXISTS delete_project_mix AFTER UPDATE OF document ON account_projects
 WHEN NEW.document IS NULL BEGIN
 DELETE FROM source_mixes WHERE account=NEW.account AND project=NEW.id;
 END;
 CREATE TABLE IF NOT EXISTS source_pieces(
 account TEXT NOT NULL,project TEXT NOT NULL,slot TEXT NOT NULL,part INTEGER NOT NULL,
 metadata TEXT NOT NULL,checksum BLOB NOT NULL,payload BLOB NOT NULL,
 PRIMARY KEY(account,project,slot,part),
 FOREIGN KEY(account,project) REFERENCES account_projects(account,id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS source_blocks(
 account TEXT NOT NULL, checksum BLOB NOT NULL, payload BLOB NOT NULL,
 PRIMARY KEY(account,checksum)) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS source_block_refs ON source_pieces(account,checksum);
 CREATE INDEX IF NOT EXISTS source_originals ON source_pieces(account,metadata) WHERE part=0;
 CREATE TRIGGER IF NOT EXISTS release_source_block AFTER DELETE ON source_pieces
 WHEN NOT EXISTS(SELECT 1 FROM source_pieces WHERE account=OLD.account AND checksum=OLD.checksum)
 BEGIN
 DELETE FROM source_blocks WHERE account=OLD.account AND checksum=OLD.checksum;
 END;
 CREATE TRIGGER IF NOT EXISTS delete_project_sources AFTER UPDATE OF document ON account_projects
 WHEN NEW.document IS NULL BEGIN
 DELETE FROM source_pieces WHERE account=NEW.account AND project=NEW.id;
 END;`

// Keep the old payload column empty for compatibility with pilot databases.
// Move existing bytes and references together or leave the old data intact.
func migrateSources(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec(`INSERT OR IGNORE INTO source_blocks(account,checksum,payload)
 SELECT account,checksum,payload FROM source_pieces WHERE length(payload)>0`); err != nil {
		return err
	}
	var mismatch bool
	if err = tx.QueryRow(`SELECT EXISTS(SELECT 1 FROM source_pieces p
 LEFT JOIN source_blocks b USING(account,checksum)
 WHERE length(p.payload)>0 AND (b.payload IS NULL OR b.payload<>p.payload))`).Scan(&mismatch); err != nil {
		return err
	}
	if mismatch {
		return project.ErrInvalid
	}
	if _, err = tx.Exec("UPDATE source_pieces SET payload=x'' WHERE length(payload)>0"); err != nil {
		return err
	}
	return tx.Commit()
}
