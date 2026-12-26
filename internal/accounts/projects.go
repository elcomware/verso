package accounts

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"strings"

	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
)

// The authenticated session determines billing. Authorised membership determines storage.
func (s *service) projects(w http.ResponseWriter, r *http.Request, user identity, fail func(int, string)) {
	ctx := r.Context()
	owner := space(ctx, user.AccountID)
	w.Header().Set("X-Studio-Account", user.AccountID)
	unavailable := func() { fail(500, "Could not access the project store.") }
	invalid := func() { fail(400, "Check the project and revision.") }
	if r.URL.Path == "/v1/projects" && r.Method == "GET" {
		rows, err := s.db.QueryContext(ctx, "SELECT id,revision,document IS NULL FROM account_projects WHERE account=? ORDER BY id", owner)
		if err != nil {
			unavailable()
			return
		}
		defer rows.Close()
		index := []projectsync.Revision{}
		for rows.Next() {
			var rec projectsync.Revision
			if err = rows.Scan(&rec.ID, &rec.Revision, &rec.Deleted); err != nil {
				unavailable()
				return
			}
			index = append(index, rec)
		}
		if rows.Err() != nil {
			unavailable()
			return
		}
		_ = json.NewEncoder(w).Encode(index)
		return
	}
	id := strings.TrimPrefix(r.URL.Path, "/v1/projects/")
	if strings.Contains(id, "/") {
		parts := strings.Split(id, "/")
		if parts[1] == "versions" {
			s.versions(w, r, user, parts, fail)
			return
		}
		s.source(w, r, user, parts, fail)
		return
	}
	if !project.ValidID(id) {
		invalid()
		return
	}
	if r.Method == "GET" {
		var document []byte
		err := s.db.QueryRowContext(ctx, "SELECT document FROM account_projects WHERE account=? AND id=? AND document IS NOT NULL", owner, id).Scan(&document)
		if errors.Is(err, sql.ErrNoRows) {
			fail(404, "Project unavailable.")
			return
		}
		if err != nil {
			unavailable()
			return
		}
		_, _ = w.Write(document)
		return
	}
	expected, err := strconv.ParseInt(r.Header.Get("If-Match"), 10, 64)
	if err != nil || expected < 0 || len(r.Header.Values("If-Match")) != 1 {
		invalid()
		return
	}
	var payload []byte
	var capacity int
	switch r.Method {
	case "PUT":
		media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || media != "application/json" || r.Header.Get("Content-Encoding") != "" {
			invalid()
			return
		}
		var p project.Project
		decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, project.MaxBytes))
		decoder.DisallowUnknownFields()
		if decoder.Decode(&p) != nil || decoder.Decode(new(any)) != io.EOF || p.ID != id || p.Validate() != nil {
			invalid()
			return
		}
		st, err := s.plan(ctx, user, "", "")
		if err != nil {
			unavailable()
			return
		}
		rules := st.Matrix[st.Tier.Public()]
		capacity = rules["projects"]
		// Downgrades never truncate an existing document. Only block new growth.
		if len(p.Pages) > rules["pages"] {
			var before []byte
			var old project.Project
			if expected == 0 || s.db.QueryRowContext(ctx, "SELECT document FROM account_projects WHERE account=? AND id=? AND revision=?", owner, id, expected).Scan(&before) != nil || json.Unmarshal(before, &old) != nil || len(p.Pages) > len(old.Pages) {
				fail(403, "Project exceeds the plan page limit.")
				return
			}
		}
		p.Revision = expected + 1
		p.Updated = s.now().UTC()
		payload, err = json.Marshal(p)
		if err != nil || len(payload) > project.MaxBytes {
			invalid()
			return
		}
	case "DELETE":
		if expected == 0 || r.ContentLength != 0 {
			invalid()
			return
		}
	default:
		fail(405, "Unsupported project request.")
		return
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		unavailable()
		return
	}
	defer tx.Rollback()
	if owner != user.AccountID {
		var role string
		if tx.QueryRowContext(ctx, "SELECT role FROM organisation_members WHERE organisation=? AND account=? AND pending=0", owner, user.AccountID).Scan(&role) != nil || role != "owner" && (role != "editor" || r.Method == "DELETE") {
			fail(403, "Organisation action unavailable.")
			return
		}
	}
	var result sql.Result
	if expected == 0 {
		result, err = tx.ExecContext(ctx, "INSERT INTO account_projects(account,id,revision,document) SELECT ?,?,1,? WHERE (SELECT COUNT(*) FROM account_projects WHERE account=? AND document IS NOT NULL)<? ON CONFLICT DO NOTHING", owner, id, payload, owner, capacity)
	} else {
		// Retain the revision after deletion so an offline client cannot revive it.
		result, err = tx.ExecContext(ctx, "UPDATE account_projects SET revision=revision+1,document=? WHERE account=? AND id=? AND revision=? AND document IS NOT NULL", payload, owner, id, expected)
	}
	if err != nil {
		unavailable()
		return
	}
	count, err := result.RowsAffected()
	if err != nil {
		unavailable()
		return
	}
	if count != 1 {
		if expected == 0 {
			var existing bool
			if tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM account_projects WHERE account=? AND id=?)", owner, id).Scan(&existing) == nil && !existing {
				fail(403, "Synced project limit reached.")
				return
			}
		}
		fail(409, "This project changed on another device.")
		return
	}
	if owner != user.AccountID && payload != nil {
		if _, err = tx.ExecContext(ctx, "INSERT INTO organisation_authors VALUES(?,?,?,?)", owner, id, expected+1, user.AccountID); err != nil {
			unavailable()
			return
		}
	}
	if err = tx.Commit(); err != nil {
		unavailable()
		return
	}
	_ = json.NewEncoder(w).Encode(projectsync.Revision{ID: id, Revision: expected + 1, Deleted: r.Method == "DELETE"})
}
