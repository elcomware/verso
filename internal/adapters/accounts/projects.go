package accounts

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"strings"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

// The authenticated session determines billing. Authorised membership determines storage.
func (s *service) projects(w http.ResponseWriter, r *http.Request, user identity, fail func(int, string)) {
	ctx := r.Context()
	owner := space(ctx, user.AccountID)
	w.Header().Set("X-Studio-Account", user.AccountID)
	unavailable := func() { fail(500, "project_store") }
	invalid := func() { fail(400, "project_revision") }
	// A project write below already resolves the active plan for quotas.
	// Guard the index, all source chunks, history and deletions as well.
	if r.Method != "PUT" || strings.Contains(strings.TrimPrefix(r.URL.Path, "/v1/projects/"), "/") {
		if ok, err := s.permits(ctx, user, "sync.projects"); err != nil {
			unavailable()
			return
		} else if !ok {
			fail(403, "storage_disabled")
			return
		}
	}
	if r.URL.Path == "/v1/projects" && r.Method == "GET" {
		index, err := s.projectStore.Index(ctx, owner)
		if err != nil {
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
		document, err := s.projectStore.Current(ctx, owner, id, 0)
		if errors.Is(err, projectsync.ErrNotFound) {
			fail(404, "project")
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
		if decoder.Decode(&p) != nil || decoder.Decode(new(any)) != io.EOF || p.ID != id || p.PrivateOwner() || p.Validate() != nil {
			invalid()
			return
		}
		st, err := s.plan(ctx, user, "", "")
		if err != nil {
			unavailable()
			return
		}
		rules := st.Matrix[st.Tier.Public()]
		if !rules.Enabled("sync.projects") {
			fail(403, "storage_disabled")
			return
		}
		capacity = rules["projects"]
		// Downgrades never truncate an existing document. Only block new growth.
		limit := rules["pages"]
		if p.IsVideo() && rules.Enabled("video") {
			limit = rules["video.scenes"]
		}
		if len(p.Pages) > limit {
			if expected == 0 {
				fail(403, "project_pages")
				return
			}
			before, loadErr := s.projectStore.Current(ctx, owner, id, expected)
			var old project.Project
			if loadErr != nil || json.Unmarshal(before, &old) != nil || len(p.Pages) > len(old.Pages) {
				fail(403, "project_pages")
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
		fail(405, "project_request")
		return
	}
	err = s.projectStore.Commit(ctx, projectsync.ProjectWrite{
		Workspace: owner, Author: user.AccountID, ID: id, Expected: expected, Capacity: capacity, Document: payload,
	})
	switch {
	case errors.Is(err, projectsync.ErrAccess):
		fail(403, "organisation_action")
	case errors.Is(err, projectsync.ErrProjectLimit):
		fail(403, "project_limit")
	case errors.Is(err, projectsync.ErrChanged):
		fail(409, "project_changed")
	case err != nil:
		unavailable()
	default:
		_ = json.NewEncoder(w).Encode(projectsync.Revision{ID: id, Revision: expected + 1, Deleted: r.Method == "DELETE"})
	}
}
