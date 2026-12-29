package syncservice_test

import (
	"context"
	"testing"

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

type localDraft struct {
	projectsync.Local
	state projectsync.State
}

func (l *localDraft) Changes(context.Context, string) (map[string]projectsync.State, error) {
	return map[string]projectsync.State{"post": l.state}, nil
}

func (l *localDraft) Get(context.Context, string) (project.Project, error) {
	return project.Project{ID: "post", Revision: l.state.Current}, nil
}

func (l *localDraft) Acknowledge(_ context.Context, _ string, before projectsync.State, cloud int64) error {
	if before != l.state {
		return project.ErrConflict
	}
	l.state.Local, l.state.Cloud = l.state.Current, cloud
	return nil
}

type remoteDraft struct {
	projectsync.Remote
	next  projectsync.Revision
	err   error
	calls int
}

func (r *remoteDraft) Commit(_ context.Context, _ string, _ int64, _ *project.Project) (projectsync.Revision, error) {
	r.calls++
	return r.next, r.err
}

func TestLocalDraftRequiresMatchingAcknowledgement(t *testing.T) {
	ctx := t.Context()
	start := projectsync.State{Current: 3, Local: 2, Cloud: 10, Enabled: true}
	local := &localDraft{state: start}
	remote := &remoteDraft{err: project.ErrConflict}
	s := &syncservice.Service{Local: local, Remote: remote}
	if got := s.Sync(syncservice.OfflineDraft(ctx), "post", false); got != projectsync.Pending || remote.calls != 0 {
		t.Fatal("offline draft contacted the remote or lost its pending state", got)
	}
	if got := s.Sync(ctx, "post", false); got != projectsync.Conflict || local.state != start {
		t.Fatal("conflicting commit advanced the revision", got)
	}
	if info, err := s.Info(ctx, "post"); err != nil || info.State != projectsync.Conflict {
		t.Fatal("conflict was not visible", info, err)
	}
	remote.err = nil
	remote.next = projectsync.Revision{ID: "post", Revision: 12}
	if got := s.Sync(ctx, "post", false); got != projectsync.Pending || local.state != start {
		t.Fatal("acknowledged a skipped revision", got)
	}
	remote.next.Revision = 11
	if got := s.Sync(ctx, "post", false); got != projectsync.Synced || local.state.Cloud != 11 || local.state.Local != 3 {
		t.Fatal("failed to acknowledge the exact pair", got)
	}
	if got := s.Sync(ctx, "post", false); got != projectsync.Synced || remote.calls != 3 {
		t.Fatal("resent an acknowledged edit", got)
	}
}
