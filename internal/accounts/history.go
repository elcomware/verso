package accounts

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
)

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

// Authorship comes from the authenticated writer of each revision.
func (s *service) versions(w http.ResponseWriter, r *http.Request, user identity, path []string, fail func(int, string)) {
	if r.Method != "GET" || !project.ValidID(path[0]) || len(path) > 3 || r.URL.RawQuery != "" {
		fail(400, "Invalid version request.")
		return
	}
	ctx := r.Context()
	const documents = `
 SELECT revision,document FROM account_projects WHERE account=?1 AND id=?2 AND document IS NOT NULL
 UNION ALL
 SELECT v.revision,v.document FROM account_versions v JOIN account_projects p
 ON v.account=p.account AND v.project=p.id WHERE v.account=?1 AND v.project=?2 AND p.document IS NOT NULL`
	missing := func() { fail(404, "Version unavailable.") }
	failed := func() { fail(500, "Could not read version history.") }
	if len(path) == 3 {
		n, err := strconv.ParseInt(path[2], 10, 64)
		if err != nil || n <= 0 || path[2] != strconv.FormatInt(n, 10) {
			fail(400, "Invalid revision.")
			return
		}
		var raw []byte
		err = s.db.QueryRowContext(ctx, `SELECT document FROM (`+documents+`) WHERE revision=?3`, space(ctx, user.AccountID), path[0], n).Scan(&raw)
		if err == sql.ErrNoRows {
			missing()
			return
		}
		if err != nil {
			failed()
			return
		}
		_, _ = w.Write(raw)
		return
	}
	// Return only metadata. Preview images are rendered on demand by Studio.
	rows, err := s.db.QueryContext(ctx, `
 SELECT v.revision,v.updated,coalesce(a.email,?3) FROM (
 SELECT revision,json_extract(CAST(document AS TEXT),'$.updated') AS updated
 FROM account_projects WHERE account=?1 AND id=?2 AND document IS NOT NULL
 UNION ALL
 SELECT revision,updated FROM account_versions WHERE account=?1 AND project=?2
 ) v LEFT JOIN organisation_authors e ON e.organisation=?1 AND e.project=?2 AND e.revision=v.revision
 LEFT JOIN accounts a ON a.id=e.author
 ORDER BY v.revision DESC`, space(ctx, user.AccountID), path[0], user.Email)
	if err != nil {
		failed()
		return
	}
	defer rows.Close()
	var versions []projectsync.Version
	for rows.Next() {
		var v projectsync.Version
		var date string
		if rows.Scan(&v.Revision, &date, &v.Author) != nil {
			failed()
			return
		}
		v.Updated, err = time.Parse(time.RFC3339Nano, date)
		if err != nil {
			failed()
			return
		}

		versions = append(versions, v)
	}
	if rows.Err() != nil {
		failed()
		return
	}
	if len(versions) == 0 {
		missing()
		return
	}
	_ = json.NewEncoder(w).Encode(versions)
}
