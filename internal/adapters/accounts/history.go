package accounts

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

// Authorship comes from the authenticated writer of each revision.
func (s *service) versions(w http.ResponseWriter, r *http.Request, user identity, path []string, fail func(int, string)) {
	if r.Method != "GET" || !project.ValidID(path[0]) || len(path) > 3 || r.URL.RawQuery != "" {
		fail(400, "version_request")
		return
	}
	ctx := r.Context()
	owner := space(ctx, user.AccountID)
	missing := func() { fail(404, "version_missing") }
	failed := func() { fail(500, "history") }
	if len(path) == 3 {
		n, err := strconv.ParseInt(path[2], 10, 64)
		if err != nil || n <= 0 || path[2] != strconv.FormatInt(n, 10) {
			fail(400, "revision")
			return
		}
		raw, err := s.history.Version(ctx, owner, path[0], n)
		if errors.Is(err, projectsync.ErrNotFound) {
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
	versions, err := s.history.Versions(ctx, owner, path[0], user.Email)
	if err != nil {
		failed()
		return
	}
	if len(versions) == 0 {
		missing()
		return
	}
	_ = json.NewEncoder(w).Encode(versions)
}
