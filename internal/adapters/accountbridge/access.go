package accountbridge

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

// Called with the installation write lock or its active access lock held.
func (b *bridge) recordMembership(w projectsync.Workspace, cloud bool) {
	a := b.active
	// The transport also carries the recipient's approved JPEG previews.
	a.transfers.Store(cloud && (w.Allows("projects.sync") || w.Allows("reviews.read")))
	if a.role == w.Role {
		return
	}
	a.role = w.Role
	if !w.Allows("projects.read") {
		a.draft = ""
		b.forget(a.session)
	}
	if b.dir == "" {
		return
	}
	if err := storeSelection(b.dir, a.session, a.role, a.organisation); err != nil {
		// Never let an older, more privileged role survive a failed disk update.
		_ = storeSession(b.dir, session{})
	}
}

// The local path never selects another profile. Check live membership before
// handling either route family. A role change applies to the next request.
func (b *bridge) authorise(ctx context.Context, action string, local bool, draft string) (projectsync.Workspace, int) {
	a := b.active
	a.accessMu.Lock()
	defer a.accessMu.Unlock()
	denied := syncservice.Membership(a.workspaceID(), "revoked", false)
	if !a.session.valid() {
		return denied, 401
	}
	var v result
	status := 401
	if !a.rejected {
		v, status = b.accountRemote().call(ctx, "workspace", a.Token, nil)
	}
	if !a.session.valid() {
		return denied, 401
	}
	var w projectsync.Workspace
	switch {
	case status == 200:
		if !v.valid(time.Now()) || v.AccountID != a.AccountID || v.Email != a.Email || v.Workspace.ID != a.workspaceID() {
			b.recordMembership(denied, false)
			return denied, 403
		}
		w = v.Workspace
		b.recordMembership(w, v.ProjectSync)
	case status == 503 && local:
		w = a.offline()
		w.Disconnected = true
	case status == 401:
		// Lock the session to the last successfully opened local draft. Keep
		// in-flight edits until bootstrap without sending them to the host.
		if !a.rejected {
			a.rejected = true
			b.forget(a.session)
			if b.dir != "" {
				_ = storeSession(b.dir, session{})
			}
		}
		if !local || draft == "" || draft != a.draft || (action != "projects.read" && action != "projects.write") {
			a.transfers.Store(false)
			if local {
				return denied, 403
			}
			return denied, 401
		}
		w = a.offline()
	default:
		if status == 403 {
			b.recordMembership(denied, false)
		}
		return denied, status
	}
	if w.Role == "revoked" || action != "" && !w.Allows(action) {
		return denied, 403
	}
	return w, 200
}

// Preserve just the current device document when a remote session ends.
// A rejected request or an unsuccessful lookup cannot select another file.
func draftID(r *http.Request) string {
	// Reading a saved version for Drive never opens it in the editor. Preserve
	// the actual in-progress document if the session ends during a backup.
	if r.Method == http.MethodGet && r.URL.Query().Get("purpose") == "drive-copy" {
		return ""
	}
	if r.Method != "GET" && r.Method != "PUT" && r.Method != "DELETE" {
		return ""
	}
	id, ok := strings.CutPrefix(r.URL.Path, "/api/projects/")
	if !ok || !project.ValidID(id) {
		return ""
	}
	return id
}

type draftResponse struct {
	http.ResponseWriter
	workspace   *workspace
	id          string
	remove      bool
	wroteHeader bool
}

func (w *draftResponse) Write(p []byte) (int, error) {
	if !w.wroteHeader {
		w.WriteHeader(http.StatusOK)
	}
	return w.ResponseWriter.Write(p)
}
func (w *draftResponse) WriteHeader(status int) {
	if w.wroteHeader {
		return
	}
	w.wroteHeader = true
	if status >= 200 && status < 300 {
		a := w.workspace
		a.accessMu.Lock()
		if !a.rejected && (a.role == "editor" || a.role == "owner" || a.role == "brand-manager") {
			if !w.remove {
				a.draft = w.id
			} else if a.draft == w.id {
				a.draft = ""
			}
		}
		a.accessMu.Unlock()
	}
	w.ResponseWriter.WriteHeader(status)
}
