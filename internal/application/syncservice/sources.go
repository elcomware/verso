package syncservice

import (
	"context"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

// Keep legacy soundtrack clients working. They cannot attest to usage
// rights, so restored pre-mixer tracks always require approval before export.
func CanUpload(p projectsync.Piece, slot string, index int) bool {
	if slot == "mix" {
		return index == 0 && p.Manifest.Valid(true)
	}
	return p.Fits(slot, index) && p.ShareAudio == (p.AudioMix != (projectsync.AudioMix{}))
}

func (s *Service) Source(ctx context.Context, id, slot string, index int, p *projectsync.Piece) (projectsync.Piece, error) {
	if !project.ValidID(id) || !projectsync.ValidPart(slot, index, p != nil) || p != nil && !CanUpload(*p, slot, index) {
		return projectsync.Piece{}, project.ErrInvalid
	}
	remote, ok := s.Remote.(projectsync.Sources)
	if !ok {
		return projectsync.Piece{}, project.ErrMissing
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.Local.Changes(ctx, id)
	if err != nil {
		return projectsync.Piece{}, err
	}
	state := rows[id]
	if !state.Enabled || state.Current == 0 {
		return projectsync.Piece{}, project.ErrMissing
	}
	if state.Cloud < 1 || state.Local != state.Current {
		return projectsync.Piece{}, project.ErrConflict
	}
	return remote.Source(ctx, id, slot, index, state.Cloud, p)
}
