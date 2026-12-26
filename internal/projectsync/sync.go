// Package projectsync reconciles one signed-in workspace. Local and cloud
// revisions advance independently. Only acknowledged pairs are baselines.
package projectsync

import (
	"context"
	"errors"
	"github.com/elcomware/social-studio/internal/project"
	"reflect"
	"sync"
	"time"
)

type Revision struct {
	ID       string `json:"id"`
	Revision int64  `json:"revision"`
	Deleted  bool   `json:"deleted,omitempty"`
}
type Remote interface {
	Index(context.Context) ([]Revision, error)
	Load(context.Context, string) (project.Project, error)
	// Commit uses the expected cloud revision. A nil document marks a deletion.
	Commit(context.Context, string, int64, *project.Project) (Revision, error)
}
type State struct {
	Current, Local, Cloud, Bytes int64
	Enabled                      bool
}
type Local interface {
	Changes(context.Context, string) (map[string]State, error)
	Consent(context.Context, string, int64, bool) error
	Get(context.Context, string) (project.Project, error)
	Apply(context.Context, Revision, State, *project.Project, bool) (string, error)
	Acknowledge(context.Context, string, State, int64) error
}
type Status string

const (
	LocalOnly Status = "local"
	Pending   Status = "pending"
	Synced    Status = "synced"
	Conflict  Status = "conflict"
)

type Info struct {
	Enabled  bool   `json:"enabled"`
	Bytes    int64  `json:"bytes"`
	State    Status `json:"state"`
	Revision int64  `json:"revision"`
}
type Service struct {
	Local  Local
	Remote Remote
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
	capability, ok := s.Remote.(interface{ ProjectSyncEnabled() bool })
	return !ok || capability.ProjectSyncEnabled()
}

func (s *Service) Info(ctx context.Context, id string) (Info, error) {
	if !project.ValidID(id) {
		return Info{}, project.ErrInvalid
	}
	rows, err := s.Local.Changes(ctx, id)
	if err != nil {
		return Info{}, err
	}
	v := rows[id]
	if v.Current == 0 {
		return Info{}, project.ErrMissing
	}
	status := LocalOnly
	enabled := v.Enabled && (ctx.Value(offlineDraftKey{}) == true || s.available())
	if enabled {
		status = Synced
		if v.Current != v.Local {
			status = Pending
			if _, seen := s.conflicts.Load(id); seen {
				status = Conflict
			}
		}
	}
	return Info{enabled, v.Bytes, status, v.Current}, nil
}
func (s *Service) Set(ctx context.Context, id string, rev int64, enabled bool) (Info, error) {
	if !project.ValidID(id) || rev < 1 {
		return Info{}, project.ErrInvalid
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.Local.Consent(ctx, id, rev, enabled); err != nil {
		return Info{}, err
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
func (s *Service) Sync(ctx context.Context, id string, keepBoth bool) Status {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.sync(ctx, id, keepBoth)
}
func (s *Service) sync(ctx context.Context, id string, keepBoth bool) Status {
	if ctx.Value(offlineDraftKey{}) == true {
		if id == "" {
			return Pending
		}
		info, err := s.Info(ctx, id)
		if err != nil {
			return Pending
		}
		return info.State
	}
	if !s.available() {
		return LocalOnly
	}
	limit := 8 * time.Second
	if keepBoth {
		limit = 40 * time.Second
	}
	ctx, cancel := context.WithTimeout(ctx, limit)
	defer cancel()
	states, err := s.Local.Changes(ctx, id)
	if err != nil {
		return Pending
	}
	if id != "" {
		if !states[id].Enabled {
			return LocalOnly
		}
		return s.remember(id, s.push(ctx, id, states[id]))
	}
	index, err := s.Remote.Index(ctx)
	if err != nil {
		return Pending
	}
	cloud := make(map[string]Revision, len(index))
	for _, r := range index {
		if !project.ValidID(r.ID) || r.Revision < 1 || cloud[r.ID].Revision != 0 {
			return Pending
		}
		cloud[r.ID] = r
		if _, exists := states[r.ID]; !exists && !r.Deleted {
			states[r.ID] = State{Enabled: true}
		}
	}
	status := Synced
	for id, before := range states {
		if !before.Enabled {
			continue
		}
		if ctx.Err() != nil {
			if status == Conflict {
				return status
			}
			return Pending
		}
		r := cloud[id]
		next := Synced
		switch {
		case r.Revision < before.Cloud:
			// A missing cloud record alone is never proof of deletion.
			next = Pending
		case r.Revision > before.Cloud:
			next = s.pull(ctx, r, before, keepBoth)
		case before.Current != before.Local:
			next = s.push(ctx, id, before)
		}
		s.remember(id, next)
		if next == Conflict || next == Pending && status == Synced {
			status = next
		}
	}
	return status
}
func (s *Service) remember(id string, status Status) Status {
	switch status {
	case Conflict:
		s.conflicts.Store(id, true)
	case Synced, LocalOnly:
		s.conflicts.Delete(id)
	}
	return status
}

func (s *Service) push(ctx context.Context, id string, before State) Status {
	if before.Current == before.Local {
		return Synced
	}
	var draft *project.Project
	if before.Current > 0 {
		p, err := s.Local.Get(ctx, id)
		if err != nil || p.ID != id || p.Revision != before.Current {
			return Pending
		}
		draft = &p
	}
	rev, err := s.Remote.Commit(ctx, id, before.Cloud, draft)
	if errors.Is(err, project.ErrConflict) {
		return Conflict
	}
	if err != nil || rev.ID != id || rev.Revision != before.Cloud+1 || rev.Deleted != (draft == nil) {
		return Pending
	}
	if s.Local.Acknowledge(ctx, id, before, rev.Revision) != nil {
		return Pending
	}
	return Synced
}

func (s *Service) pull(ctx context.Context, rev Revision, before State, keepBoth bool) Status {
	var incoming *project.Project
	if !rev.Deleted {
		p, err := s.Remote.Load(ctx, rev.ID)
		if err != nil || p.ID != rev.ID || p.Revision != rev.Revision || p.Validate() != nil {
			return Pending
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
				return Pending
			}
			p.Revision, p.Updated = incoming.Revision, incoming.Updated
			same = reflect.DeepEqual(p, *incoming)
		}
		if same {
			if s.Local.Acknowledge(ctx, rev.ID, before, rev.Revision) != nil {
				return Pending
			}
			return Synced
		}
		if !keepBoth {
			return Conflict
		}
	}
	copyID, err := s.Local.Apply(ctx, rev, before, incoming, dirty)
	if err != nil {
		return Pending
	}
	if copyID != "" {
		return s.push(ctx, copyID, State{Current: 1, Enabled: true})
	}
	return Synced
}
