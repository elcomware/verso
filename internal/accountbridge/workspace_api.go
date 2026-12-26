package accountbridge

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
)

const workspacePrefix = "/api/v1/workspaces"

// workspaceAPI is reached with the installation generation pinned and the
// active workspace locked. The route never selects a database or a token.
// Only the signed-in user's own workspace is enrolled in this pilot.
func (b *bridge) workspaceAPI(w http.ResponseWriter, r *http.Request) {
	active := b.active
	if !active.session.valid() {
		fail(w, 401)
		return
	}
	if r.URL.RawQuery != "" || r.URL.RawPath != "" || r.URL.ForceQuery {
		fail(w, 400)
		return
	}
	list := r.URL.Path == workspacePrefix
	var target string
	if list {
		if r.Method != "GET" {
			w.WriteHeader(405)
			return
		}
	} else {
		sub, ok := strings.CutPrefix(r.URL.Path, workspacePrefix+"/"+active.AccountID+"/")
		if !ok {
			fail(w, 403)
			return
		}
		target = workspaceOperation(r.Method, strings.Split(sub, "/"))
		if target == "" {
			http.NotFound(w, r)
			return
		}
	}
	// The explicit workspace contract requires a fresh membership check.
	// Ordinary offline edits stay on the installation's existing local API.
	account, status := b.remote.status(r.Context(), active.session, "me", nil)
	if status != 200 {
		if status == 401 || status == 403 {
			active.transfers.Store(false)
		}
		fail(w, status)
		return
	}
	active.transfers.Store(account.ProjectSync)
	if list {
		resources := []string{"projects", "jobs"}
		if account.ProjectSync {
			resources = append(resources, "revisions", "assets")
		}
		reply(w, 200, []map[string]any{{"id": active.AccountID, "role": "owner", "resources": resources}})
		return
	}
	if !account.ProjectSync && (strings.HasPrefix(target, "project-sync/") || strings.HasPrefix(target, "project-sources/")) {
		fail(w, 403)
		return
	}
	forwarded := r.Clone(r.Context())
	forwarded.URL.Path = "/api/" + target
	forwarded.RequestURI = forwarded.URL.RequestURI()
	active.api.ServeHTTP(w, forwarded)
}

// Keep the contract closed. Adding a local route never exposes it here
// without a deliberate choice of verb, resource and identifiers.
func workspaceOperation(method string, parts []string) string {
	if len(parts) == 0 {
		return ""
	}
	get, post := method == "GET", method == "POST"
	switch parts[0] {
	case "projects":
		if len(parts) == 1 && get {
			return "projects"
		}
		if len(parts) < 2 || !project.ValidID(parts[1]) {
			return ""
		}
		id := parts[1]
		if len(parts) == 2 && (get || method == "PUT" || method == "DELETE") {
			return "projects/" + id
		}
		if len(parts) == 3 {
			switch parts[2] {
			case "sync":
				if get || post {
					return "project-sync/" + id
				}
			case "revisions":
				if get {
					return "project-sync/" + id + "/versions"
				}
			case "resolve":
				if post {
					return "project-sync/" + id + "/resolve"
				}
			}
		}
		if len(parts) == 4 && get && parts[2] == "revisions" {
			n, err := strconv.ParseInt(parts[3], 10, 64)
			if err == nil && n > 0 && strconv.FormatInt(n, 10) == parts[3] {
				return "project-sync/" + id + "/versions/" + parts[3]
			}
		}
		if len(parts) == 5 && parts[2] == "assets" && projectsync.ValidSlot(parts[3]) {
			n, err := strconv.Atoi(parts[4])
			if err == nil && strconv.Itoa(n) == parts[4] && (get && n >= -1 || method == "PUT" && n >= 0) {
				return "project-sources/" + id + "/" + parts[3] + "/" + parts[4]
			}
		}
	case "jobs":
		if len(parts) == 1 && (get || post) {
			return "deliveries"
		}
		if len(parts) < 2 || !project.ValidID(parts[1]) {
			return ""
		}
		if len(parts) == 2 && (method == "DELETE" || get && parts[1] == "due") {
			return "deliveries/" + parts[1]
		}
		if len(parts) == 3 {
			if (get || post) && parts[2] == "comments" {
				return "deliveries/" + parts[1] + "/comments"
			}
			if get && parts[2] == "media" {
				return "deliveries/" + parts[1] + "/media"
			}
			if post {
				switch parts[2] {
				case "handoff", "confirm", "reconcile", "replace", "approve", "withdraw":
					return "deliveries/" + parts[1] + "/" + parts[2]
				}
			}
		}
	}
	return ""
}
