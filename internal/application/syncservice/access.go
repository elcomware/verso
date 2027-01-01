package syncservice

import (
	"slices"
	"strings"

	"github.com/elcomware/verso/internal/ports/projectsync"
)

func Membership(id, role string, cloud bool) projectsync.Workspace {
	w := projectsync.Workspace{ID: id, Role: role, Resources: []string{}, Actions: []string{}}
	add := func(values ...string) { w.Actions = append(w.Actions, values...) }
	switch role {
	case "owner", "editor":
		w.Resources = append(w.Resources, "projects", "jobs")
		add("projects.read", "projects.write", "articles.write", "jobs.read", "jobs.write", "jobs.comment", "jobs.cancel", "jobs.publish")
		if role == "owner" {
			add("projects.delete", "jobs.approve", "channels.manage")
		}
		if cloud {
			w.Resources = append(w.Resources, "revisions", "assets")
			add("projects.sync", "revisions.read", "assets.read", "assets.write", "reviews.read", "reviews.share")
		}
	case "brand-manager":
		w.Resources = append(w.Resources, "projects", "jobs")
		add("projects.read", "projects.write", "kits.publish", "jobs.read", "jobs.comment")
	case "reviewer":
		w.Resources = append(w.Resources, "jobs")
		add("jobs.read", "jobs.comment")
		if cloud {
			add("reviews.read")
		}
	default:
		w.Role = "revoked"
	}
	return w
}

// A network interruption may leave account-bound local drafts and local
// approval available. It never permits uploading or dispatching a job.
func Offline(id, role string) projectsync.Workspace {
	w := Membership(id, role, false)
	w.Actions = slices.DeleteFunc(w.Actions, func(action string) bool {
		return action == "channels.manage" || action == "jobs.publish" || action == "jobs.write" || action == "kits.publish"
	})
	return w
}

// ResourceAction is shared by the versioned installation API and its older
// aliases. The account service separately verifies every cloud operation.
func ResourceAction(method, target string) string {
	p := strings.Split(target, "/")
	get := method == "GET" || method == "HEAD"
	post := method == "POST"
	switch p[0] {
	case "draft-sets":
		if get && (len(p) == 1 || len(p) == 2 && p[1] != "" || len(p) == 3 && (p[1] == "after" || p[1] == "manifest" || p[1] == "source") && p[2] != "" || len(p) == 5 && p[1] == "source" && p[2] != "" && p[3] == "revision" && p[4] != "") {
			return "projects.read"
		}
		if post && (len(p) == 1 || len(p) == 2 && p[1] == "mixed") {
			return "projects.write"
		}
	case "campaigns":
		// Controlled source operations are private project authoring, never job
		// approval or publishing. Restrict the exact supported verbs and paths.
		if get && (len(p) == 2 && p[1] != "" || len(p) == 3 && (p[1] == "project" || p[1] == "document") && p[2] != "" || len(p) == 4 && (p[1] == "project" || p[1] == "document") && p[2] != "" && p[3] == "origin" || len(p) == 5 && (p[1] == "project" || p[1] == "document") && p[2] != "" && p[3] == "after" && p[4] != "") {
			return "projects.read"
		}
		if post && (len(p) == 1 || len(p) == 3 && p[1] != "" && (p[2] == "correct" || p[2] == "apply" || p[2] == "undo-application")) {
			return "projects.write"
		}
	case "projects":
		if get && len(p) >= 3 && p[2] == "history" {
			return "revisions.read"
		}
		if get {
			return "projects.read"
		}
		if method == "PUT" {
			return "projects.write"
		}
		if method == "DELETE" {
			return "projects.delete"
		}
	case "project-sync":
		// This read reports only device state, including pending offline edits.
		if method == "GET" && len(p) == 2 && p[1] != "" {
			return "projects.read"
		}
		if len(p) > 2 && p[2] == "versions" && get {
			return "revisions.read"
		}
		if get || post {
			return "projects.sync"
		}
	case "project-sources", "device-library":
		if get {
			return "assets.read"
		}
		if method == "PUT" {
			return "assets.write"
		}
	case "pack-media":
		if len(p) == 2 && p[1] == "discovery" {
			if get {
				return "assets.read"
			}
			return ""
		}
		if get && (len(p) == 1 || len(p) == 2 && p[1] == "preview") {
			return "projects.read"
		}
		if post && len(p) > 1 {
			return "projects.write"
		}
	case "kit-releases":
		if get {
			return "projects.read"
		}
		if post && len(p) == 1 {
			return "kits.publish"
		}
	case "kits", "media":
		if get {
			return "projects.read"
		}
		if post || method == "PUT" {
			return "projects.write"
		}
	case "channels":
		if get && len(p) == 3 && p[1] == "authorization" {
			return "channels.manage"
		}
		if post && len(p) == 2 && p[1] == "disconnect" {
			return "channels.manage"
		}
		if len(p) >= 2 && p[1] == "profiles" && ((post && len(p) == 2) || (method == "DELETE" && len(p) == 3)) {
			return "channels.manage"
		}
		if get {
			return "jobs.read"
		}
	case "articles":
		// A public review link or jobs.read alone cannot open private drafts.
		// Only a publisher can request a CMS payload or record a handoff.
		if get && (len(p) == 1 || len(p) == 2 && p[1] != "") {
			return "projects.read"
		}
		if len(p) < 2 || p[1] == "" || p[1] == "due" {
			return ""
		}
		if len(p) == 2 {
			switch method {
			case "PUT":
				return "articles.write"
			case "DELETE":
				return "projects.delete"
			}
		}
		if len(p) == 3 {
			if get && (p[2] == "wordpress" || p[2] == "ghost") {
				return "jobs.publish"
			}
			if post {
				switch p[2] {
				case "submit", "reopen":
					return "jobs.write"
				case "approve":
					return "jobs.approve"
				case "cancel":
					return "jobs.cancel"
				case "confirm":
					return "jobs.publish"
				}
			}
		}
	case "deliveries":
		if get {
			return "jobs.read"
		}
		if method == "DELETE" && len(p) == 2 {
			return "jobs.cancel"
		}
		if post {
			if len(p) == 1 {
				return "jobs.write"
			}
			if len(p) == 3 {
				switch p[2] {
				case "cancel-series":
					return "jobs.cancel"
				case "comments":
					return "jobs.comment"
				case "replace":
					return "jobs.write"
				case "withdraw", "approve":
					return "jobs.approve"
				case "handoff", "confirm", "reconcile":
					return "jobs.publish"
				}
			}
		}
	}
	return ""
}

// Cloud-enabled review actions address only the selected organisation's
// explicit grants. An unaccepted invitation confers no authority.
func Team(org projectsync.Organisation, cloud bool) projectsync.Workspace {
	if org.Pending {
		return Membership(org.ID, "revoked", false)
	}
	w := Membership(org.ID, org.Role, cloud)
	w.Organisation = &org

	if org.Role == "owner" {
		w.Actions = append(w.Actions, "members.manage")
	}
	return w
}
