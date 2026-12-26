package accounts

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	_ "time/tzdata"
	"unicode/utf8"

	"github.com/elcomware/social-studio/internal/projectsync"
)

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
 INSERT INTO organisation_members VALUES(NEW.id,NEW.owner,'owner',0); END;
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

type teamContext struct{}

func space(ctx context.Context, account string) string {
	if team, ok := ctx.Value(teamContext{}).(string); ok {
		return team
	}
	return account
}
func validTeamID(s string) bool {
	if len(s) != 32 || strings.ToLower(s) != s {
		return false
	}
	_, err := hex.DecodeString(s)
	return err == nil
}

const membershipQuery = `SELECT o.id,o.name,o.locale,o.zone,m.role,m.pending
 FROM organisations o JOIN organisation_members m ON o.id=m.organisation
 WHERE m.account=?`

func (s *service) teamMembership(ctx context.Context, id, account string) (projectsync.Workspace, error) {
	org := projectsync.Organisation{ID: id}
	err := s.db.QueryRowContext(ctx, membershipQuery+" AND o.id=? AND m.pending=0", account, id).Scan(&org.ID, &org.Name, &org.Locale, &org.Zone, &org.Role, &org.Pending)
	if errors.Is(err, sql.ErrNoRows) {
		return projectsync.Membership(id, "revoked", false), nil
	}
	if err != nil {
		return projectsync.Workspace{}, err
	}
	return projectsync.Team(org, s.projectSync), nil
}

// Account IDs are resolved from the verified session and registered addresses.
// Invitations create no privileges until accepted by that same recipient.
func (s *service) organisations(w http.ResponseWriter, r *http.Request, u identity, fail func(int, string)) {
	ctx := r.Context()
	id := u.AccountID
	grant, err := s.membership(ctx, id)
	if err != nil {
		fail(503, "Workspace unavailable.")
		return
	}
	if grant.Role == "revoked" {
		fail(403, "Workspace access removed.")
		return
	}
	var out projectsync.Directory
	out.Organisations = []projectsync.Organisation{}
	route := strings.TrimPrefix(r.URL.Path, "/v1/organisations")
	invalid := func() { fail(400, "Check organisation details.") }
	denied := func() { fail(403, "Organisation action unavailable.") }
	unavailable := func() { fail(503, "Organisation directory unavailable.") }
	if r.Method == "POST" {
		args := map[string][]string{
			"/create": {"name", "locale", "zone"},
			"/update": {"id", "name", "locale", "zone"},
			"/invite": {"id", "email", "role"},
			"/role":   {"id", "email", "role"},
			"/remove": {"id", "email"},
			"/accept": {"id"}, "/decline": {"id"},
		}
		keys, ok := args[route]
		if !ok {
			invalid()
			return
		}
		v, ok := fields(w, r, keys...)
		if !ok || route != "/create" && !validTeamID(v["id"]) {
			invalid()
			return
		}
		if route == "/create" || route == "/update" {
			name, lang, zone := v["name"], v["locale"], v["zone"]
			if name == "" || utf8.RuneCountInString(name) > 80 || (lang != "en" && lang != "fr") || zone == "" || zone == "Local" || len(zone) > 64 {
				invalid()
				return
			}
			if _, err := time.LoadLocation(zone); err != nil {
				invalid()
				return
			}
		}
		var result sql.Result
		switch route {
		case "/create":
			if grant.Role != "owner" {
				denied()
				return
			}
			var uid [16]byte
			rand.Read(uid[:])
			out.Created = hex.EncodeToString(uid[:])
			result, err = s.db.ExecContext(ctx, `INSERT INTO organisations(id,owner,name,locale,zone)
   SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM organisations WHERE owner=?)<100 ON CONFLICT DO NOTHING`, out.Created, id, v["name"], v["locale"], v["zone"], id)
		case "/update":
			result, err = s.db.ExecContext(ctx, "UPDATE OR IGNORE organisations SET name=?,locale=?,zone=? WHERE id=? AND owner=?", v["name"], v["locale"], v["zone"], v["id"], id)
		case "/accept", "/decline":
			query := "DELETE FROM organisation_members"
			if route == "/accept" {
				query = "UPDATE organisation_members SET pending=0"
			}
			result, err = s.db.ExecContext(ctx, query+" WHERE account=? AND organisation=? AND pending=1", id, v["id"])
		default:
			email, role := canonical(v["email"]), v["role"]
			if email == "" || email == u.Email || route != "/remove" && role != "editor" && role != "reviewer" && role != "brand-manager" {
				invalid()
				return
			}
			// Check ownership in the mutation, including role changes and revocation.
			const where = ` WHERE organisation=? AND account=(SELECT id FROM accounts WHERE email=?) AND role<>'owner'
   AND EXISTS(SELECT 1 FROM organisations WHERE id=organisation AND owner=?)`
			switch route {
			case "/invite":
				result, err = s.db.ExecContext(ctx, `INSERT OR IGNORE INTO organisation_members
    SELECT o.id,a.id,?,1 FROM organisations o JOIN accounts a ON a.email=?
    WHERE o.id=? AND o.owner=? AND a.id<>o.owner AND (SELECT COUNT(*) FROM organisation_members WHERE organisation=o.id)<100`, role, email, v["id"], id)
			case "/role":
				result, err = s.db.ExecContext(ctx, "UPDATE organisation_members SET role=?"+where, role, v["id"], email, id)
			case "/remove":
				result, err = s.db.ExecContext(ctx, "DELETE FROM organisation_members"+where, v["id"], email, id)
			}
		}
		if err != nil {
			unavailable()
			return
		}
		if count, err := result.RowsAffected(); err != nil || count != 1 {
			if route == "/create" || route == "/invite" {
				fail(409, "Check the organisation name or registered account.")
				return
			}
			denied()
			return
		}
	} else if r.Method != "GET" || route != "" && !strings.HasPrefix(route, "/members/") {
		invalid()
		return
	}
	if team, ok := strings.CutPrefix(route, "/members/"); ok {
		if !validTeamID(team) {
			invalid()
			return
		}
		rows, err := s.db.QueryContext(ctx, `SELECT a.email,m.role,m.pending FROM organisation_members m
  JOIN organisations o ON o.id=m.organisation JOIN accounts a ON a.id=m.account
  WHERE o.id=? AND o.owner=? ORDER BY m.role='owner' DESC,m.pending,a.email`, team, id)
		if err != nil {
			unavailable()
			return
		}
		defer rows.Close()
		for rows.Next() {
			var m projectsync.Member
			if rows.Scan(&m.Email, &m.Role, &m.Pending) != nil {
				unavailable()
				return
			}
			out.Members = append(out.Members, m)
		}
		if rows.Err() != nil {
			unavailable()
			return
		}
		if len(out.Members) == 0 {
			denied()
			return
		}
	} else {
		rows, err := s.db.QueryContext(ctx, membershipQuery+" ORDER BY m.pending,o.name COLLATE NOCASE,o.id", id)
		if err != nil {
			unavailable()
			return
		}
		defer rows.Close()
		for rows.Next() {
			var o projectsync.Organisation
			if rows.Scan(&o.ID, &o.Name, &o.Locale, &o.Zone, &o.Role, &o.Pending) != nil {
				unavailable()
				return
			}
			out.Organisations = append(out.Organisations, o)
		}
		if rows.Err() != nil {
			unavailable()
			return
		}
	}
	_ = json.NewEncoder(w).Encode(out)
}
