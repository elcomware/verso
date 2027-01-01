package accountbridge

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

const workspacePrefix = "/api/v1/workspaces"

// workspaceAPI is reached with the installation generation pinned and the
// active workspace locked. The route never selects a database or a token.
// Only the selected workspace can receive these operations.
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
		sub, ok := strings.CutPrefix(r.URL.Path, workspacePrefix+"/"+active.workspaceID()+"/")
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
	action := ""
	if !list {
		action = syncservice.ResourceAction(r.Method, target)
		if action == "" {
			http.NotFound(w, r)
			return
		}
	}
	membership, status := b.authorise(r.Context(), action, false, "")
	if status != 200 {
		fail(w, status)
		return
	}
	if target == "draft-sets/mixed" && r.Method == "POST" && !membership.Allows("articles.write") {
		fail(w, 403)
		return
	}
	if list {
		reply(w, 200, []projectsync.Workspace{membership})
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
	case "draft-sets":
		if get && len(parts) == 1 {
			return "draft-sets"
		}
		if get && len(parts) == 3 && (parts[1] == "after" || parts[1] == "manifest" || parts[1] == "source") && project.ValidID(parts[2]) {
			return strings.Join(parts, "/")
		}
		if get && len(parts) == 5 && parts[1] == "source" && project.ValidID(parts[2]) && parts[3] == "revision" {
			n, e := strconv.ParseInt(parts[4], 10, 64)
			if e == nil && n > 0 && strconv.FormatInt(n, 10) == parts[4] {
				return strings.Join(parts, "/")
			}
		}

		if len(parts) == 1 && post {
			return "draft-sets"
		}
		if len(parts) == 2 && post && parts[1] == "mixed" {
			return "draft-sets/mixed"
		}
		if len(parts) == 2 && get && project.ValidID(parts[1]) {
			return "draft-sets/" + parts[1]
		}
	case "campaigns":
		if get && len(parts) == 4 && (parts[1] == "project" || parts[1] == "document") && project.ValidID(parts[2]) && parts[3] == "origin" {
			return strings.Join(parts, "/")
		}

		if get && len(parts) == 3 && (parts[1] == "project" || parts[1] == "document") && project.ValidID(parts[2]) {
			return "campaigns/" + parts[1] + "/" + parts[2]
		}
		if get && len(parts) == 5 && (parts[1] == "project" || parts[1] == "document") && project.ValidID(parts[2]) && parts[3] == "after" && project.ValidID(parts[4]) {
			return "campaigns/" + parts[1] + "/" + parts[2] + "/after/" + parts[4]
		}

		if len(parts) == 1 && post {
			return "campaigns"
		}
		if len(parts) < 2 || !project.ValidID(parts[1]) {
			return ""
		}
		if len(parts) == 2 && get {
			return "campaigns/" + parts[1]
		}
		if len(parts) == 3 && post && (parts[2] == "correct" || parts[2] == "apply" || parts[2] == "undo-application") {
			return "campaigns/" + parts[1] + "/" + parts[2]
		}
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
		if len(parts) == 5 && parts[2] == "assets" && (get || method == "PUT") {
			n, err := strconv.Atoi(parts[4])
			if err == nil && strconv.Itoa(n) == parts[4] && projectsync.ValidPart(parts[3], n, method == "PUT") {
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
