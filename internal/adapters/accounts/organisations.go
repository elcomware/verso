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

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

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

const membershipQuery = `SELECT o.id,o.name,o.locale,o.zone,m.role,m.pending,m.invite_until
 FROM organisations o JOIN organisation_members m ON o.id=m.organisation
 WHERE m.account=?`

func (s *service) teamMembership(ctx context.Context, id, account string) (projectsync.Workspace, error) {
	org := projectsync.Organisation{ID: id}
	var unusedUntil int64
	err := s.db.QueryRowContext(ctx, membershipQuery+" AND o.id=? AND m.pending=0", account, id).Scan(&org.ID, &org.Name, &org.Locale, &org.Zone, &org.Role, &org.Pending, &unusedUntil)
	if errors.Is(err, sql.ErrNoRows) {
		return syncservice.Membership(id, "revoked", false), nil
	}
	if err != nil {
		return projectsync.Workspace{}, err
	}
	return syncservice.Team(org, s.projectSync), nil
}

// Account IDs are resolved from the verified session and registered addresses.
// Invitations create no privileges until accepted by that same recipient.
func (s *service) organisations(w http.ResponseWriter, r *http.Request, u identity, fail func(int, string)) {
	ctx := r.Context()
	now := s.now().UTC()
	until := now.Add(7 * 24 * time.Hour).Unix()
	id := u.AccountID
	grant, err := s.membership(ctx, id)
	if err != nil {
		fail(503, "workspace")
		return
	}
	if grant.Role == "revoked" {
		fail(403, "workspace_removed")
		return
	}
	var out projectsync.Directory
	out.Organisations = []projectsync.Organisation{}
	route := strings.TrimPrefix(r.URL.Path, "/v1/organisations")
	invalid := func() { fail(400, "organisation_details") }
	denied := func() { fail(403, "organisation_action") }
	unavailable := func() { fail(503, "directory") }
	if r.Method == "POST" {
		args := map[string][]string{
			"/create": {"name", "locale", "zone"},
			"/update": {"id", "name", "locale", "zone"},
			"/invite": {"id", "email", "role"},
			"/role":   {"id", "email", "role"},
			"/remove": {"id", "email"},
			"/renew":  {"id", "email"},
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
   VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING`, out.Created, id, v["name"], v["locale"], v["zone"])
		case "/update":
			result, err = s.db.ExecContext(ctx, "UPDATE OR IGNORE organisations SET name=?,locale=?,zone=? WHERE id=? AND owner=?", v["name"], v["locale"], v["zone"], v["id"], id)
		case "/accept":
			result, err = s.db.ExecContext(ctx, `UPDATE organisation_members SET pending=0,invite_until=0
 WHERE account=? AND organisation=? AND pending=1 AND (invite_until=0 OR invite_until>?)`, id, v["id"], now.Unix())
		case "/decline":
			result, err = s.db.ExecContext(ctx, "DELETE FROM organisation_members WHERE account=? AND organisation=? AND pending=1", id, v["id"])
		default:
			email, role := canonical(v["email"]), v["role"]
			if email == "" || email == u.Email || route != "/remove" && route != "/renew" && role != "editor" && role != "reviewer" && role != "brand-manager" {
				invalid()
				return
			}
			// Check ownership in the mutation, including role changes and revocation.
			const where = ` WHERE organisation=? AND account=(SELECT id FROM accounts WHERE email=?) AND role<>'owner'
   AND EXISTS(SELECT 1 FROM organisations WHERE id=organisation AND owner=?)`
			switch route {
			case "/invite":
				result, err = s.db.ExecContext(ctx, `INSERT OR IGNORE INTO organisation_members(organisation,account,role,pending,invite_until)
    SELECT o.id,a.id,?,1,? FROM organisations o JOIN accounts a ON a.email=?
    WHERE o.id=? AND o.owner=? AND a.id<>o.owner`, role, until, email, v["id"], id)
			case "/renew":
				result, err = s.db.ExecContext(ctx, "UPDATE organisation_members SET invite_until=?"+where+" AND pending=1", until, v["id"], email, id)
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
				fail(409, "organisation_conflict")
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
		rows, err := s.db.QueryContext(ctx, `SELECT a.email,m.role,m.pending,m.invite_until FROM organisation_members m
  JOIN organisations o ON o.id=m.organisation JOIN accounts a ON a.id=m.account
  WHERE o.id=? AND o.owner=? ORDER BY m.role='owner' DESC,m.pending,a.email`, team, id)
		if err != nil {
			unavailable()
			return
		}
		defer rows.Close()
		for rows.Next() {
			var m projectsync.Member
			var expiry int64
			if rows.Scan(&m.Email, &m.Role, &m.Pending, &expiry) != nil {
				unavailable()
				return
			}
			m.InviteExpiresAt, m.InvitationExpired = invitationDetails(m.Pending, expiry, now)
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
			var expiry int64
			if rows.Scan(&o.ID, &o.Name, &o.Locale, &o.Zone, &o.Role, &o.Pending, &expiry) != nil {
				unavailable()
				return
			}
			o.InviteExpiresAt, o.InvitationExpired = invitationDetails(o.Pending, expiry, now)
			out.Organisations = append(out.Organisations, o)
		}
		if rows.Err() != nil {
			unavailable()
			return
		}
	}
	_ = json.NewEncoder(w).Encode(out)
}

// Return the account service's authoritative clock decision, not the client's clock.
func invitationDetails(pending bool, expiry int64, now time.Time) (string, bool) {
	if !pending || expiry == 0 {
		return "", false
	}
	return time.Unix(expiry, 0).UTC().Format(time.RFC3339), expiry <= now.Unix()
}
