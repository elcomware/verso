package publishing

// EW-071 is a deterministic local rehearsal. It does not implement
// core.Publisher, accept credentials, create URLs, or touch the live queue.
import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"image/jpeg"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/publishing/core"
)

var instagramNumber = regexp.MustCompile(`^[1-9][0-9]{0,31}$`)

type instagramSlide struct {
	Page, Alt string
	JPEG      []byte
}

type instagramPost struct {
	Workspace, ID, Account, Subject string
	Project                         string
	Revision                        int64
	ScheduledAt                     time.Time
	Caption                         string
	DiscloseAI                      bool
	Slides                          []instagramSlide
}

// Evidence is supplied afresh at each tick. A social profile label alone
// cannot replace grant evidence or a separate decision about temporary access.
type instagramEvidence struct {
	Workspace, Fingerprint, Approver                  string
	ApprovedAt, ConsentAt                             time.Time
	Revision                                          int64
	Grant                                             core.Grant
	Plan, CanPublish, QuotaAvailable, TemporaryAccess bool
}

type instagramImage struct {
	Page, Alt            string
	Digest               [32]byte
	Bytes, Width, Height int
}
type instagramManifest struct {
	Workspace, ID, Account, Subject, Project string
	Revision                                 int64
	ScheduledAt                              time.Time
	Caption                                  string
	DiscloseAI                               bool
	Images                                   []instagramImage
}

func (m instagramManifest) fingerprint() string {
	// A different order, alt text, caption, disclosure, schedule, destination
	// or project revision always requires a fresh review of the whole set.
	b, err := json.Marshal([]any{"instagram", "public", "carousel", m})
	if err != nil {
		return ""
	}
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

func instagramText(value string, limit int) bool {
	return utf8.ValidString(value) && utf8.RuneCountInString(value) <= limit && !strings.ContainsRune(value, 0)
}

func instagramImageFor(s instagramSlide) (instagramImage, error) {
	b := s.JPEG
	if !project.ValidID(s.Page) || !instagramText(s.Alt, 1000) || len(b) > 8_000_000 ||
		!bytes.HasPrefix(b, []byte{0xff, 0xd8}) || !bytes.HasSuffix(b, []byte{0xff, 0xd9}) ||
		bytes.Count(b, []byte{0xff, 0xd8}) != 1 || bytes.Count(b, []byte{0xff, 0xd9}) != 1 {
		return instagramImage{}, core.ErrMedia
	}
	// Accept plain rendered JPEGs only. Exclude metadata-bearing app
	// extensions (including EXIF, MPO and JPS) and embedded comments.
	for _, marker := range []byte{0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xeb, 0xec, 0xed, 0xee, 0xef, 0xfe} {
		if bytes.Contains(b, []byte{0xff, marker}) {
			return instagramImage{}, core.ErrMedia
		}
	}
	cfg, err := jpeg.DecodeConfig(bytes.NewReader(b))
	w, h := cfg.Width, cfg.Height
	if err != nil || w < 320 || w > 1440 || h <= 0 || w*5 < h*4 || w*100 > 191*h {
		return instagramImage{}, core.ErrMedia
	}
	if _, err := jpeg.Decode(bytes.NewReader(b)); err != nil {
		return instagramImage{}, core.ErrMedia
	}
	return instagramImage{Page: s.Page, Alt: s.Alt, Digest: sha256.Sum256(b), Bytes: len(b), Width: w, Height: h}, nil
}

func prepareInstagramPost(p instagramPost) (instagramManifest, error) {
	var m instagramManifest
	if !project.ValidID(p.ID) || !project.ValidID(p.Workspace) || !project.ValidID(p.Project) || p.Revision < 1 ||
		!instagramNumber.MatchString(p.Subject) || strings.TrimSpace(p.Account) == "" || !instagramText(p.Account, 512) ||
		p.ScheduledAt.IsZero() || p.ScheduledAt.Year() > 9999 || !instagramText(p.Caption, 2200) ||
		strings.Count(p.Caption, "#") > 30 || strings.Count(p.Caption, "@") > 20 {
		return m, core.ErrInvalid
	}
	if len(p.Slides) < 2 || len(p.Slides) > 20 {
		return m, core.ErrMedia
	}
	m = instagramManifest{Workspace: p.Workspace, ID: p.ID, Project: p.Project, Revision: p.Revision, Account: p.Account,
		Subject: p.Subject, ScheduledAt: p.ScheduledAt.UTC(), Caption: p.Caption, DiscloseAI: p.DiscloseAI}
	seen := map[string]bool{}
	for _, s := range p.Slides {
		img, err := instagramImageFor(s)
		if err != nil || seen[s.Page] {
			return instagramManifest{}, core.ErrMedia
		}
		if len(m.Images) > 0 {
			first := m.Images[0]
			if first.Width*img.Height != img.Width*first.Height {
				return instagramManifest{}, core.ErrMedia
			}
		}
		seen[s.Page] = true
		m.Images = append(m.Images, img)
	}
	return m, nil
}

func (m instagramManifest) check(at time.Time, e instagramEvidence) error {
	if e.Workspace != m.Workspace || !e.CanPublish || !e.Plan {
		return core.ErrAccess
	}
	if e.Fingerprint == "" || e.Fingerprint != m.fingerprint() || e.Revision != m.Revision ||
		strings.TrimSpace(e.Approver) == "" || e.ApprovedAt.IsZero() || e.ApprovedAt.After(at) {
		return core.ErrApproval
	}
	if !e.TemporaryAccess || e.ConsentAt.IsZero() || e.ConsentAt.After(at) {
		return core.ErrConsent
	}
	g := e.Grant
	if !g.Approved || g.Account != m.Account || g.Channel != "instagram" || g.Subject != m.Subject ||
		g.Role != "business" && g.Role != "creator" || !g.ExpiresAt.After(at) || !g.ExpiresAt.After(m.ScheduledAt) ||
		!slices.Contains(g.Permissions, "instagram_business_basic") ||
		!slices.Contains(g.Permissions, "instagram_business_content_publish") {
		return core.ErrGrant
	}
	if !e.QuotaAvailable {
		return core.ErrCooldown
	}
	for _, img := range m.Images {
		if !slices.Contains(g.MediaTypes, "image/jpeg") || img.Bytes > g.MaxBytes || img.Width*img.Height > g.MaxPixels {
			return core.ErrMedia
		}
	}
	return nil
}

// The fixture can supply only inert status observations. A simulated lookup
// is independent from the initial simulated submission response.
type instagramObservation struct {
	Children []string
	Parent   string
	PostID   string
	Lookup   *instagramLookup
}
type instagramLookup struct {
	ID, Subject, Type, Caption string
	At                         time.Time
	Digests                    [][32]byte
}

const (
	instagramChildren = "processing children"
	instagramParent   = "processing carousel"
	instagramReady    = "ready for rehearsal"
	instagramVerified = "verified rehearsal"
	instagramWindow   = 5 * time.Minute
)

type instagramRehearsal struct {
	manifest             instagramManifest
	phase, receipt       string
	last, deadline, next time.Time
	temporary            map[int][32]byte
	attempts             int
}

func newInstagramRehearsal(p instagramPost, at time.Time, e instagramEvidence) (*instagramRehearsal, error) {
	m, err := prepareInstagramPost(p)
	if err != nil {
		return nil, err
	}
	if !at.Before(m.ScheduledAt) {
		return nil, core.ErrTime
	}
	if err = m.check(at, e); err != nil {
		return nil, err
	}
	return &instagramRehearsal{manifest: m, phase: core.Queued, last: at}, nil
}

func (r *instagramRehearsal) stop(phase string, err error) error {
	clear(r.temporary)
	r.phase = phase
	return err
}

// temporary is deliberately a digest-only ledger, never a server or file
// store. Its simulated permissions expire even if no further tick arrives.
func (r *instagramRehearsal) accessible(slot int, at time.Time) bool {
	_, ok := r.temporary[slot]
	return ok && r.phase == instagramChildren && !at.Before(r.last) && at.Before(r.deadline)
}

func (r *instagramRehearsal) tick(ctx context.Context, at time.Time, e instagramEvidence, v instagramObservation) error {
	switch r.phase {
	case core.Queued, instagramChildren, instagramParent, instagramReady:
	default:
		return core.ErrConflict
	}
	hold := func(err error) error { return r.stop(core.Held, err) }
	if err := ctx.Err(); err != nil {
		return r.stop(core.Cancelled, err)
	}
	due := r.manifest.ScheduledAt
	if at.Before(r.last) || at.After(due.Add(core.LateLimit)) {
		return hold(core.ErrTime)
	}
	r.last = at
	if err := r.manifest.check(at, e); err != nil {
		return hold(err)
	}
	if r.phase == core.Queued {
		if at.Before(due.Add(-2 * instagramWindow)) {
			return nil
		}
		r.temporary = make(map[int][32]byte, len(r.manifest.Images))
		for i, img := range r.manifest.Images {
			r.temporary[i] = img.Digest
		}
		r.phase = instagramChildren
		r.deadline = at.Add(instagramWindow)
		r.next = at.Add(time.Minute)
		return nil
	}
	if r.phase != instagramReady {
		if at.After(r.deadline) || at.Equal(r.deadline) && r.next.After(r.deadline) {
			return hold(core.ErrTime)
		}
		if at.Before(r.next) {
			return nil
		}
		r.next = at.Add(time.Minute)
		poll := func(code string) error {
			switch code {
			case "FINISHED":
				return nil
			case "IN_PROGRESS":
				if !at.Before(r.deadline) {
					return hold(core.ErrTime)
				}
				return nil
			case "ERROR", "EXPIRED":
				return r.stop(core.Failed, core.ErrMedia)
			case "PUBLISHED":
				return r.stop(core.Unknown, core.ErrPending)
			default:
				return hold(core.ErrReview)
			}
		}
		if r.phase == instagramChildren {
			if len(v.Children) != len(r.manifest.Images) {
				return hold(core.ErrReview)
			}
			for i, code := range v.Children {
				if _, ok := r.temporary[i]; !ok {
					continue
				}
				if err := poll(code); err != nil {
					return err
				}
				if code == "FINISHED" {
					delete(r.temporary, i)
				}
			}
			if len(r.temporary) == 0 {
				r.phase = instagramParent
				r.deadline = at.Add(instagramWindow)
			}
			return nil
		}
		if err := poll(v.Parent); err != nil {
			return err
		}
		if v.Parent != "FINISHED" {
			return nil
		}
		r.phase = instagramReady
	}
	if at.Before(due) {
		return nil
	}
	// Exactly one simulated write. Neither success nor uncertainty can re-enter
	// the processing path. Never write a synthetic receipt into the real queue.
	r.attempts++
	return r.verify(at, v)
}

// An uncertain receipt may be checked later against the original attempt.
// No branch of verification may advance the submission counter.
func (r *instagramRehearsal) verify(at time.Time, v instagramObservation) error {
	x := v.Lookup
	if !instagramNumber.MatchString(v.PostID) || x == nil || x.ID != v.PostID || x.Subject != r.manifest.Subject ||
		x.Type != "CAROUSEL_ALBUM" || x.Caption != r.manifest.Caption || !x.At.Equal(at) || len(x.Digests) != len(r.manifest.Images) {
		return r.stop(core.Unknown, core.ErrPending)
	}
	for i, img := range r.manifest.Images {
		if x.Digests[i] != img.Digest {
			return r.stop(core.Unknown, core.ErrPending)
		}
	}
	r.receipt = x.ID
	return r.stop(instagramVerified, nil)
}
