package accounts

import (
	"context"
	"strings"

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/infrastructure/database"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func (s *service) membership(ctx context.Context, account string) (projectsync.Workspace, error) {
	role, err := database.WorkspaceRole(ctx, s.db, account)
	if team, ok := ctx.Value(teamContext{}).(string); ok {
		if err != nil || role == "" {
			return syncservice.Membership(team, "revoked", false), err
		}
		return s.teamMembership(ctx, team, account)
	}
	return syncservice.Membership(account, role, s.projectSync), err
}

func cloudAction(method, path string) string {
	if path == "/v1/reviews" || strings.HasPrefix(path, "/v1/reviews/") {
		if method == "GET" {
			return "reviews.read"
		}
		return "reviews.share"
	}
	parts := strings.Split(strings.TrimPrefix(path, "/v1/"), "/")
	if len(parts) >= 3 {
		switch parts[2] {
		case "sources":
			return syncservice.ResourceAction(method, "project-sources")
		case "versions":
			return "revisions.read"
		}
	}
	return syncservice.ResourceAction(method, "projects")
}
