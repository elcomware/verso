// Package syncservice reconciles one signed-in workspace. Local and cloud
// revisions advance independently. Only acknowledged pairs are baselines.
package syncservice

import (
	"context"
	"errors"
	"reflect"
	"sync"
	"time"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

var _ projectsync.Synchronizer = (*Service)(nil)

type Service struct {
	Local  projectsync.Local
	Remote projectsync.Remote
	mu     sync.Mutex
	// Derived UI hint only. Every sync re-checks revisions even after restart.
	conflicts sync.Map
}

type offlineDraftKey struct{}

// OfflineDraft preserves local consent and revision information without calling
// the remote. A disabled pilot or revoked grant must not receive this context.
func OfflineDraft(ctx context.Context) context.Context {
	return context.WithValue(ctx, offlineDraftKey{}, true)
}

func (s *Service) available() bool {
	capability, ok := s.Remote.(projectsync.Capability)
	return !ok || capability.ProjectSyncEnabled()
}

func (s *Service) Info(ctx context.Context, id string) (projectsync.Info, error) {
	if !project.ValidID(id) {
		return projectsync.Info{}, project.ErrInvalid
	}
	rows, err := s.Local.Changes(ctx, id)
	if err != nil {
		return projectsync.Info{}, err
	}
	v := rows[id]
	if v.Current == 0 {
		return projectsync.Info{}, project.ErrMissing
	}
	status := projectsync.LocalOnly
	enabled := v.Enabled && (ctx.Value(offlineDraftKey{}) == true || s.available())
	if enabled {
		status = projectsync.Synced
		if v.Current != v.Local {
			status = projectsync.Pending
			if _, seen := s.conflicts.Load(id); seen {
				status = projectsync.Conflict
			}
		}
	}
	return projectsync.Info{Enabled: enabled, Bytes: v.Bytes, State: status, Revision: v.Current}, nil
}
func (s *Service) Set(ctx context.Context, id string, rev int64, enabled bool) (projectsync.Info, error) {
	if !project.ValidID(id) || rev < 1 {
		return projectsync.Info{}, project.ErrInvalid
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.Local.Consent(ctx, id, rev, enabled); err != nil {
		return projectsync.Info{}, err
	}
	info, err := s.Info(ctx, id)
	if !enabled {
		s.conflicts.Delete(id)
	}
	if err == nil && enabled {
		info.State = s.sync(ctx, id, false)
	}
	return info, err
}

// A local edit is durable before the network call. The bounded sync never
// waits on network I/O while holding a database transaction.
func (s *Service) Sync(ctx context.Context, id string, keepBoth bool) projectsync.Status {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.sync(ctx, id, keepBoth)
}
func (s *Service) sync(ctx context.Context, id string, keepBoth bool) projectsync.Status {
	if ctx.Value(offlineDraftKey{}) == true {
		if id == "" {
			return projectsync.Pending
		}
		info, err := s.Info(ctx, id)
		if err != nil {
			return projectsync.Pending
		}
		return info.State
	}
	if !s.available() {
		return projectsync.LocalOnly
	}
	limit := 8 * time.Second
	if keepBoth {
		limit = 40 * time.Second
	}
	ctx, cancel := context.WithTimeout(ctx, limit)
	defer cancel()
	states, err := s.Local.Changes(ctx, id)
	if err != nil {
		return projectsync.Pending
	}
	if id != "" {
		if !states[id].Enabled {
			return projectsync.LocalOnly
		}
		return s.remember(id, s.push(ctx, id, states[id]))
	}
	index, err := s.Remote.Index(ctx)
	if err != nil {
		return projectsync.Pending
	}
	cloud := make(map[string]projectsync.Revision, len(index))
	for _, r := range index {
		if !project.ValidID(r.ID) || r.Revision < 1 || cloud[r.ID].Revision != 0 {
			return projectsync.Pending
		}
		cloud[r.ID] = r
		if _, exists := states[r.ID]; !exists && !r.Deleted {
			states[r.ID] = projectsync.State{Enabled: true}
		}
	}
	status := projectsync.Synced
	for id, before := range states {
		if !before.Enabled {
			continue
		}
		if ctx.Err() != nil {
			if status == projectsync.Conflict {
				return status
			}
			return projectsync.Pending
		}
		r := cloud[id]
		next := projectsync.Synced
		switch {
		case r.Revision < before.Cloud:
			// A missing cloud record alone is never proof of deletion.
			next = projectsync.Pending
		case r.Revision > before.Cloud:
			next = s.pull(ctx, r, before, keepBoth)
		case before.Current != before.Local:
			next = s.push(ctx, id, before)
		}
		s.remember(id, next)
		if next == projectsync.Conflict || next == projectsync.Pending && status == projectsync.Synced {
			status = next
		}
	}
	return status
}
func (s *Service) remember(id string, status projectsync.Status) projectsync.Status {
	switch status {
	case projectsync.Conflict:
		s.conflicts.Store(id, true)
	case projectsync.Synced, projectsync.LocalOnly:
		s.conflicts.Delete(id)
	}
	return status
}

func (s *Service) push(ctx context.Context, id string, before projectsync.State) projectsync.Status {
	if before.Current == before.Local {
		return projectsync.Synced
	}
	var draft *project.Project
	if before.Current > 0 {
		p, err := s.Local.Get(ctx, id)
		if err != nil || p.ID != id || p.Revision != before.Current {
			return projectsync.Pending
		}
		draft = &p
	}
	rev, err := s.Remote.Commit(ctx, id, before.Cloud, draft)
	if errors.Is(err, project.ErrConflict) {
		return projectsync.Conflict
	}
	if err != nil || rev.ID != id || rev.Revision != before.Cloud+1 || rev.Deleted != (draft == nil) {
		return projectsync.Pending
	}
	if s.Local.Acknowledge(ctx, id, before, rev.Revision) != nil {
		return projectsync.Pending
	}
	return projectsync.Synced
}

func (s *Service) pull(ctx context.Context, rev projectsync.Revision, before projectsync.State, keepBoth bool) projectsync.Status {
	var incoming *project.Project
	if !rev.Deleted {
		p, err := s.Remote.Load(ctx, rev.ID)
		if err != nil || p.ID != rev.ID || p.Revision != rev.Revision || p.Validate() != nil {
			return projectsync.Pending
		}
		incoming = &p
	}
	dirty := before.Current != before.Local
	if dirty {
		// A network interruption after a successful write can lose the ACK.
		same := rev.Deleted && before.Current == 0
		if incoming != nil && before.Current != 0 {
			p, err := s.Local.Get(ctx, rev.ID)
			if err != nil || p.Revision != before.Current {
				return projectsync.Pending
			}
			p.Revision, p.Updated = incoming.Revision, incoming.Updated
			same = reflect.DeepEqual(p, *incoming)
		}
		if same {
			if s.Local.Acknowledge(ctx, rev.ID, before, rev.Revision) != nil {
				return projectsync.Pending
			}
			return projectsync.Synced
		}
		if !keepBoth {
			return projectsync.Conflict
		}
	}
	copyID, err := s.Local.Apply(ctx, rev, before, incoming, dirty)
	if err != nil {
		return projectsync.Pending
	}
	if copyID != "" {
		return s.push(ctx, copyID, projectsync.State{Current: 1, Enabled: true})
	}
	return projectsync.Synced
}
