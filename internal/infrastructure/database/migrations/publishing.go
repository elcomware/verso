package migrations

import (
	"context"
	"database/sql"
)

// SQLitePublishing upgrades a workspace queue in place. Optional provider
// rehearsals have their own migrations and are never enabled here.
func SQLitePublishing(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	_, err = tx.Exec(`CREATE TABLE IF NOT EXISTS deliveries(
 id TEXT PRIMARY KEY,
 channel TEXT NOT NULL, project TEXT NOT NULL, scheduled INTEGER NOT NULL,
 caption TEXT NOT NULL, alt TEXT NOT NULL, image TEXT NOT NULL,
 auto INTEGER NOT NULL, account TEXT NOT NULL, consent_at INTEGER,
 status TEXT NOT NULL, receipt TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '',
 updated INTEGER NOT NULL,
 CHECK ((auto=0 AND account='' AND consent_at IS NULL) OR
 (auto=1 AND account<>'' AND consent_at IS NOT NULL))
 );
 CREATE INDEX IF NOT EXISTS deliveries_due ON deliveries(status,channel,scheduled);`)
	if err != nil {
		return err
	}
	// Add scheduling metadata without rebuilding the table or rewriting
	// approved media. Existing queues retain their original UTC instants.
	for _, col := range []string{"time_zone", "local_time", "replaced_by", "revision", "audience", "subject", "blocked_by", "profile_id", "series_id", "styles", "manual_post_link", "manual_album", "manual_album_archive_prepared"} {
		var exists bool
		if err = tx.QueryRow("SELECT EXISTS(SELECT 1 FROM pragma_table_info('deliveries') WHERE name=?)", col).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			if _, err = tx.Exec("ALTER TABLE deliveries ADD COLUMN " + col + " TEXT"); err != nil {
				return err
			}
		}
	}
	if _, err = tx.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS delivery_revision ON deliveries(channel,account,revision,scheduled)
 WHERE auto=1 AND status IN ('queued','sending','published','unknown')`); err != nil {
		return err
	}
	// A supplied post link is append-only, separate from provider evidence.
	if _, err = tx.Exec(`CREATE TRIGGER IF NOT EXISTS confirm_manual_post_link
 BEFORE UPDATE OF manual_post_link ON deliveries
 WHEN OLD.manual_post_link IS NOT NEW.manual_post_link
 AND NOT (OLD.status='manual' AND NEW.status='confirmed' AND OLD.auto=0 AND NEW.auto=0
 AND OLD.receipt='' AND NEW.receipt='' AND COALESCE(OLD.manual_post_link,'')='')
 BEGIN SELECT RAISE(ABORT,'Immutable manual post link'); END;`); err != nil {
		return err
	}
	if _, err = tx.Exec(reliabilityTables); err != nil {
		return err
	}
	if _, err = tx.Exec(profileSchema + disconnectSchema); err != nil {
		return err
	}
	if _, err = tx.Exec(`CREATE TRIGGER IF NOT EXISTS immutable_admitted_manual_album
 BEFORE UPDATE OF manual_album ON deliveries
 WHEN (OLD.manual_album IS NOT NULL AND OLD.manual_album IS NOT NEW.manual_album)
 OR (NEW.manual_album IS NOT NULL AND (NEW.auto<>0 OR NEW.image<>'' OR NEW.receipt<>'' OR NOT json_valid(NEW.manual_album)))
 BEGIN SELECT RAISE(ABORT,'Immutable manual album delivery'); END;
 CREATE TRIGGER IF NOT EXISTS immutable_manual_album_delivery_fields
 BEFORE UPDATE OF channel,project,scheduled,caption,alt,image,auto,account,profile_id,revision,time_zone,local_time ON deliveries
 WHEN OLD.manual_album IS NOT NULL AND (OLD.channel IS NOT NEW.channel OR OLD.project IS NOT NEW.project OR OLD.scheduled IS NOT NEW.scheduled OR OLD.caption IS NOT NEW.caption OR OLD.alt IS NOT NEW.alt OR OLD.image IS NOT NEW.image OR OLD.auto IS NOT NEW.auto OR OLD.account IS NOT NEW.account OR OLD.profile_id IS NOT NEW.profile_id OR OLD.revision IS NOT NEW.revision OR OLD.time_zone IS NOT NEW.time_zone OR OLD.local_time IS NOT NEW.local_time)
 BEGIN SELECT RAISE(ABORT,'Immutable reviewed album delivery fields'); END;
 CREATE TRIGGER IF NOT EXISTS immutable_manual_album_archive_preparation
 BEFORE UPDATE OF manual_album_archive_prepared ON deliveries
 WHEN (OLD.manual_album_archive_prepared IS NOT NULL AND OLD.manual_album_archive_prepared IS NOT NEW.manual_album_archive_prepared) OR (NEW.manual_album_archive_prepared IS NOT NULL AND NEW.manual_album IS NULL)
 BEGIN SELECT RAISE(ABORT,'Invalid archive preparation'); END;
 CREATE TRIGGER IF NOT EXISTS guard_manual_album_insert BEFORE INSERT ON deliveries
 WHEN NEW.manual_album IS NOT NULL
 BEGIN SELECT RAISE(ABORT,'Use reviewed manual album admission'); END;
 CREATE TRIGGER IF NOT EXISTS hold_changed_album_profile AFTER UPDATE OF name,handle,channel,kind,removed ON social_profiles
 WHEN OLD.name IS NOT NEW.name OR OLD.handle IS NOT NEW.handle OR OLD.channel IS NOT NEW.channel OR OLD.kind IS NOT NEW.kind OR OLD.removed IS NOT NEW.removed
 BEGIN UPDATE deliveries SET status='held',updated=CAST(unixepoch('subsec')*1000 AS INTEGER),error='The manual album destination changed.' WHERE manual_album IS NOT NULL AND profile_id=OLD.id AND status IN ('queued','manual'); END;`); err != nil {
		return err
	}
	if err = initApprovals(tx); err != nil {
		return err
	}
	return tx.Commit()
}

// Attempt records contain only provider object IDs, never upload URLs,
// credentials or API payloads. Keep checks append-only for later review.
const reliabilityTables = `
CREATE TABLE IF NOT EXISTS delivery_attempts(
 id TEXT PRIMARY KEY, started INTEGER NOT NULL, author TEXT NOT NULL, media TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS delivery_checks(
 delivery TEXT NOT NULL, checked INTEGER NOT NULL, status TEXT NOT NULL, receipt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS checks_by_delivery ON delivery_checks(delivery, checked);
CREATE TABLE IF NOT EXISTS delivery_limits(
 channel TEXT NOT NULL, account TEXT NOT NULL, until_ms INTEGER NOT NULL,
 strikes INTEGER NOT NULL, PRIMARY KEY(channel,account)
);
CREATE INDEX IF NOT EXISTS receipts_by_account ON deliveries(channel, account, receipt)
 WHERE status='published';
CREATE INDEX IF NOT EXISTS uncertain_deliveries ON deliveries(channel, revision)
 WHERE status IN ('sending', 'unknown');`

const profileSchema = `
CREATE TABLE IF NOT EXISTS social_profiles(
 id TEXT PRIMARY KEY, channel TEXT NOT NULL, name TEXT NOT NULL,
 handle TEXT NOT NULL, unique_handle TEXT NOT NULL, kind TEXT NOT NULL,
 removed INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS social_active ON social_profiles(channel,unique_handle)
 WHERE removed IS NULL;
CREATE INDEX IF NOT EXISTS delivery_profile ON deliveries(profile_id);
CREATE INDEX IF NOT EXISTS delivery_series ON deliveries(series_id);
CREATE TABLE IF NOT EXISTS series_media(id TEXT PRIMARY KEY,image TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS immutable_series_media BEFORE UPDATE ON series_media
 BEGIN SELECT RAISE(ABORT,'Immutable series media'); END;
CREATE TRIGGER IF NOT EXISTS immutable_delivery_target BEFORE UPDATE OF profile_id,series_id,styles ON deliveries
 WHEN OLD.profile_id IS NOT NEW.profile_id OR OLD.series_id IS NOT NEW.series_id OR OLD.styles IS NOT NEW.styles
 BEGIN SELECT RAISE(ABORT,'Immutable delivery target'); END;
CREATE TRIGGER IF NOT EXISTS immutable_social_identity BEFORE UPDATE OF id,channel,name,handle,unique_handle,kind ON social_profiles
 BEGIN SELECT RAISE(ABORT,'Immutable social identity'); END;
CREATE TRIGGER IF NOT EXISTS hold_removed_social_profile AFTER UPDATE OF removed ON social_profiles
 WHEN NEW.removed IS NOT NULL
 BEGIN UPDATE deliveries SET status='held',error='The selected profile was removed. Review the destination again.',updated=NEW.removed
 WHERE profile_id=NEW.id AND auto=0 AND status IN ('queued','awaiting','manual'); END;`

// Only the host can approve a connection. An owner may decline its use in
// one workspace. Keep that decision across restarts and stale grant files.
const disconnectSchema = `
CREATE TABLE IF NOT EXISTS channel_disconnects(
 channel TEXT NOT NULL, account TEXT NOT NULL, subject TEXT NOT NULL,
 through_ms INTEGER NOT NULL, PRIMARY KEY(channel,account,subject)
);
CREATE INDEX IF NOT EXISTS pending_identities ON deliveries(channel,account,subject)
 WHERE auto=1 AND status IN ('queued','awaiting','sending');`

const threadTable = `
CREATE TABLE IF NOT EXISTS delivery_notes (
 delivery TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL,
 PRIMARY KEY(delivery,id)
);`

// The review snapshot and subsequent decision survive cancellation and
// withdrawal. A new deliverable needs a new ID and a fresh decision.
const approvalTables = `
CREATE TABLE IF NOT EXISTS delivery_approvals (
 delivery TEXT PRIMARY KEY, project_id TEXT NOT NULL, body TEXT NOT NULL,
 approver TEXT, approved_at INTEGER, invalidated INTEGER,
 CHECK ((approved_at IS NULL) = (approver IS NULL))
);
CREATE INDEX IF NOT EXISTS approved_projects ON delivery_approvals(project_id);
CREATE TRIGGER IF NOT EXISTS hold_changed_output
 AFTER UPDATE OF channel,account,subject,auto,caption,alt,image,audience,revision,consent_at,scheduled,project ON deliveries
 WHEN OLD.audience IS NOT NULL AND (OLD.status IN ('awaiting','queued','manual') OR
 (OLD.status='sending' AND NOT EXISTS (SELECT 1 FROM delivery_attempts WHERE id=OLD.id)))
 AND (OLD.channel IS NOT NEW.channel OR OLD.account IS NOT NEW.account OR OLD.subject IS NOT NEW.subject OR OLD.auto IS NOT NEW.auto
 OR OLD.caption IS NOT NEW.caption OR OLD.alt IS NOT NEW.alt OR OLD.image IS NOT NEW.image
 OR OLD.audience IS NOT NEW.audience OR OLD.revision IS NOT NEW.revision
 OR OLD.consent_at IS NOT NEW.consent_at OR OLD.scheduled IS NOT NEW.scheduled OR OLD.project IS NOT NEW.project)
 BEGIN
 UPDATE deliveries SET status='held', updated=CAST(unixepoch('subsec')*1000 AS INTEGER),
   error='The delivery changed. Prepare a new version for approval.' WHERE id=OLD.id;
 END;
CREATE TRIGGER IF NOT EXISTS invalidate_approval
 AFTER UPDATE OF status ON deliveries WHEN NEW.status='held'
 BEGIN
 UPDATE delivery_approvals SET invalidated=NEW.updated WHERE delivery=NEW.id AND invalidated IS NULL;
 END;`

// Every project writer (including restore and sync) invalidates pending
// approvals in the same commit. A claim may still be preparing media.
// Once the provider attempt is recorded, keep its receipt or uncertain
// outcome intact to avoid enabling duplicate posts.
const holdProject = `
 BEGIN
 UPDATE deliveries SET status='held', updated=CAST(unixepoch('subsec')*1000 AS INTEGER),
   error='The project changed. Prepare a new version for approval.'
 WHERE id IN (SELECT delivery FROM delivery_approvals WHERE project_id=OLD.id AND invalidated IS NULL)
 AND (status IN ('awaiting','queued','manual') OR
 (status='sending' AND NOT EXISTS (SELECT 1 FROM delivery_attempts WHERE id=deliveries.id)));
 END;`

func initApprovals(tx *sql.Tx) error {
	if _, err := tx.Exec(approvalTables + threadTable); err != nil {
		return err
	}
	var projects bool
	if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='projects')").Scan(&projects); err != nil || !projects {
		// Standalone queues can still read their pre-existing unbound jobs.
		return err
	}
	_, err := tx.Exec(`CREATE TRIGGER IF NOT EXISTS hold_changed_project
 AFTER UPDATE OF id,document,revision ON projects
 WHEN OLD.id IS NOT NEW.id OR OLD.revision IS NOT NEW.revision OR OLD.document IS NOT NEW.document` + holdProject +
		`CREATE TRIGGER IF NOT EXISTS hold_removed_project AFTER DELETE ON projects` + holdProject)
	if err != nil {
		return err
	}
	_, err = tx.Exec(`CREATE TRIGGER IF NOT EXISTS hold_changed_manual_album_source
 AFTER UPDATE OF id,document,revision ON projects
 WHEN OLD.id IS NOT NEW.id OR OLD.revision IS NOT NEW.revision OR OLD.document IS NOT NEW.document
 BEGIN UPDATE deliveries SET status='held',updated=CAST(unixepoch('subsec')*1000 AS INTEGER),error='The album changed. Review a new version.' WHERE manual_album IS NOT NULL AND json_extract(manual_album,'$.review.source.projectId')=OLD.id AND status IN ('queued','manual'); END;
 CREATE TRIGGER IF NOT EXISTS hold_removed_manual_album_source AFTER DELETE ON projects
 BEGIN UPDATE deliveries SET status='held',updated=CAST(unixepoch('subsec')*1000 AS INTEGER),error='The album source was removed.' WHERE manual_album IS NOT NULL AND json_extract(manual_album,'$.review.source.projectId')=OLD.id AND status IN ('queued','manual'); END;`)
	return err
}

// SQLiteInstagramTrial applies only to the isolated, offline Instagram rehearsal.
func SQLiteInstagramTrial(ctx context.Context, db *sql.DB) error {
	_, err := db.ExecContext(ctx, `
CREATE TABLE IF NOT EXISTS instagram_trials(
 workspace TEXT NOT NULL, id TEXT NOT NULL, subject TEXT NOT NULL,
 content BLOB NOT NULL, scheduled INTEGER NOT NULL, wake INTEGER,
 approval TEXT NOT NULL, snapshot BLOB NOT NULL, phase TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts IN (0,1)),
 receipt TEXT NOT NULL DEFAULT '', PRIMARY KEY(workspace,id));
CREATE INDEX IF NOT EXISTS instagram_trial_due ON instagram_trials(workspace,wake);
CREATE UNIQUE INDEX IF NOT EXISTS instagram_trial_receipt ON instagram_trials(workspace,subject,receipt)
 WHERE receipt<>'';
CREATE TABLE IF NOT EXISTS instagram_trial_media(
 workspace TEXT NOT NULL, id TEXT NOT NULL, slot INTEGER NOT NULL, jpeg BLOB NOT NULL,
 PRIMARY KEY(workspace,id,slot));`)
	return err
}

// SQLiteLinkedInTrial creates the ordered image set within the delivery's
// approval transaction only when the offline fixture provides such a set.
func SQLiteLinkedInTrial(ctx context.Context, tx *sql.Tx) error {
	_, err := tx.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS linkedin_trial_images(
  delivery TEXT NOT NULL, slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 19),
  kind TEXT NOT NULL, alt TEXT NOT NULL, image BLOB NOT NULL,
  PRIMARY KEY(delivery,slot))`)
	return err
}
