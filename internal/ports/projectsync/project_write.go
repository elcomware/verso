package projectsync

import (
	"time"

	"github.com/elcomware/verso/internal/domain/project"
)

// Shared write preparation contract for both normal and compound native CAS
// writes. Permission and lease acquisition remain the caller's responsibility.
// PrepareNewProject shares the native revision-zero validation with scoped
// compound creation. It never writes or authorizes an existing document.
func PrepareNewProject(p project.Project, owner bool, now time.Time) (project.Project, error) {
	if p.Revision != 0 {
		return project.Project{}, project.ErrConflict
	}
	if err := p.Validate(); err != nil {
		return project.Project{}, err
	}
	if p.PrivateOwner() {
		if !owner {
			return project.Project{}, ErrAccess
		}
		p.OwnerRestricted = true
	}
	p.Revision = 1
	p.Updated = now.UTC()
	return p, nil
}

// PrepareExistingProject is shared with a transaction-bound native correction.
// The caller supplies the current saved project; persistence must still CAS.
func PrepareExistingProject(p, old project.Project, owner bool, now time.Time) (project.Project, error) {
	if p.Validate() != nil {
		return project.Project{}, project.ErrInvalid
	}
	if old.ID != p.ID {
		return project.Project{}, project.ErrConflict
	}
	if old.PrivateOwner() {
		p.OwnerRestricted = true
	}
	if p.PrivateOwner() {
		if !owner {
			return project.Project{}, ErrAccess
		}
		p.OwnerRestricted = true
	}
	if p.Revision <= 0 || old.Revision != p.Revision {
		return project.Project{}, project.ErrConflict
	}
	p.Revision++
	p.Updated = now.UTC()
	return p, nil
}
