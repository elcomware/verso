package host

import (
	"context"
	"path/filepath"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/domain/project"
)

// Copy a self-contained poster only. Do not start a second workspace server,
// enable publishing, transfer account state or remove the guest's original.
func (b release) copyGuestPoster(ctx context.Context, source, destination, id string, revision int64) error {
	from, err := b.OpenWorkspace(filepath.Join(source, "studio.db"))
	if err != nil {
		return err
	}
	defer from.DB.Close()
	doc, err := (application.ProjectService{Repo: from.Projects}).Load(ctx, id)
	if err != nil {
		return err
	}
	if doc.Revision != revision {
		return project.ErrConflict
	}
	if !selfContainedGuestPoster(doc) {
		return project.ErrInvalid
	}
	to, err := b.OpenWorkspace(filepath.Join(destination, "studio.db"))
	if err != nil {
		return err
	}
	defer to.DB.Close()
	// Create-only using the original project ID, so a retry can never overwrite
	// a newer destination revision or silently create a second copy.
	doc.Revision = 0
	_, err = (application.ProjectService{Repo: to.Projects, Now: time.Now}).Save(ctx, doc)
	return err
}

// This first local handoff is intentionally limited to editable self-contained
// posters. Reject protected content, user fonts, installed packs, linked media,
// review data, timing or variants, rather than silently dropping dependencies.
func selfContainedGuestPoster(doc project.Project) bool {
	if doc.Category() != "poster" || doc.PrivateOwner() || len(doc.Pages) != 1 || len(doc.ImageSources) != 0 || doc.Mockup != nil || len(doc.ReviewComments) != 0 || len(doc.ApprovedCopy) != 0 || len(doc.Characters) != 0 || doc.Captions != nil || doc.CaptionsFr != nil || len(doc.NarrationScript) != 0 {
		return false
	}
	p := doc.Pages[0]
	custom := func(face string) bool { return strings.HasPrefix(face, "StudioFont_") }
	if p.Edition == "account-brand" || p.Picture != "" || p.Background != nil || p.Artwork != nil || p.Timing != nil || len(p.ChannelCaptions) != 0 {
		return false
	}
	if b := p.Brand; b != nil && (b.Logo != "" || custom(b.Font) || custom(b.Heading) || b.LabelStyle != nil && custom(b.LabelStyle.Face)) {
		return false
	}
	for _, l := range p.Layers {
		if l.LibraryPack != nil || l.Photo != "" || custom(l.Face) {
			return false
		}
		for _, runs := range l.Runs {
			for _, run := range runs {
				if custom(run.Typeface) {
					return false
				}
			}
		}
	}
	return true
}
