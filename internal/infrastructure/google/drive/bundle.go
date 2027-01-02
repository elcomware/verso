package drive

import (
	"bytes"
	"encoding/json"
	"io"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

// Parts are opaque slices, never standalone audio or video files. Their digests
// cover the framing too. The complete file digest covers the joined payload.
const (
	projectMIME = "application/vnd.verso.project+json"
	partMIME    = "application/vnd.verso.media"
	partHeader  = "VERSO-MEDIA-1\n"
	partSize    = 16 << 20
)

type original struct {
	Digest string `json:"digest"`
	Size   int    `json:"size"`
	Type   string `json:"type"`
	Name   string `json:"name"`
}

type bundle struct {
	Project json.RawMessage `json:"project"`
	Media   struct {
		Version int `json:"version"`
		Models  []struct {
			original
			Asset string `json:"asset"`
		} `json:"models,omitempty"`
		Clips []struct {
			original
			Asset string `json:"asset"`
		} `json:"clips"`
		Tracks []struct {
			original
			Slot string `json:"slot"`
			Mix  struct {
				Approved         bool                         `json:"approved"`
				Gain             *float64                     `json:"gain"`
				Muted            *bool                        `json:"muted"`
				Start            *float64                     `json:"start"`
				TrimStart        *float64                     `json:"trimStart"`
				TrimEnd          *float64                     `json:"trimEnd"`
				FadeIn           *float64                     `json:"fadeIn"`
				FadeOut          *float64                     `json:"fadeOut"`
				Pan              float64                      `json:"pan,omitempty"`
				PolarityInverted projectsync.InvertedPolarity `json:"polarityInverted,omitempty"`
				EQ               projectsync.TrackEQ          `json:"eq,omitzero"`
				GainCurve        projectsync.GainCurve        `json:"gainCurve,omitzero"`
				PanCurve         projectsync.PanCurve         `json:"panCurve,omitzero"`
			} `json:"mix"`
		} `json:"tracks"`
	} `json:"media"`
	Parts    map[string][]string `json:"parts"`
	Previous json.RawMessage     `json:"previous,omitempty"`
}

func decode(b []byte, v any) bool {
	dec := json.NewDecoder(bytes.NewReader(b))
	dec.DisallowUnknownFields()
	return dec.Decode(v) == nil && dec.Decode(new(any)) == io.EOF
}

// Legacy drafts and the document inside a bundle must pass the same checks.
func validateProject(b []byte) (*project.Project, error) {
	if len(b) > project.MaxBytes {
		return nil, ErrTooLarge
	}
	var p project.Project
	if !decode(b, &p) {
		return nil, ErrInvalid
	}
	if p.PrivateOwner() {
		return nil, ErrDenied
	}
	for _, page := range p.Pages {
		if page.Edition == "account-brand" {
			return nil, ErrDenied
		}
	}
	if p.Validate() != nil {
		return nil, ErrInvalid
	}
	return &p, nil
}

func validateBundle(b []byte) error {
	var v bundle
	if !decode(b, &v) || !(v.Media.Version == 1 && v.Media.Models == nil || v.Media.Version == 2 && v.Media.Models != nil) || v.Media.Clips == nil || v.Media.Tracks == nil || v.Parts == nil {
		return ErrInvalid
	}
	var previous string
	if v.Previous != nil && (json.Unmarshal(v.Previous, &previous) != nil || !digestID.MatchString(previous)) {
		return ErrInvalid
	}
	p, err := validateProject(v.Project)
	if err != nil {
		return err
	}
	// One original can back multiple cuts or a number of independently mixed
	// tracks. A manifest must describe exactly those originals, no extras.
	clips := map[string]bool{}
	clipDigests := map[string]string{}
	models := map[string]bool{}
	for _, page := range p.Pages {
		if page.Timing != nil && page.Timing.Model != nil {
			models[page.Timing.Model.Asset] = true
		}
		if page.Timing != nil && page.Timing.Source != nil {
			clips[page.Timing.Source.Asset] = true
			if page.Timing.Source.SHA256 != "" {
				clipDigests[page.Timing.Source.Asset] = page.Timing.Source.SHA256
			}
		}
	}
	if len(clips) != len(v.Media.Clips) || len(v.Media.Tracks) > 12 {
		return ErrInvalid
	}
	inventory := map[string]original{}
	record := func(f original) bool {
		if prev, found := inventory[f.Digest]; found && (prev.Size != f.Size || prev.Type != f.Type) {
			return false
		}
		inventory[f.Digest] = f
		return f.Name != "" && strings.TrimSpace(f.Name) == f.Name && utf8.RuneCountInString(f.Name) <= 255 &&
			f.Name != "." && f.Name != ".." && !strings.ContainsAny(f.Name, "/\\") && strings.IndexFunc(f.Name, unicode.IsControl) < 0
	}
	for _, m := range v.Media.Models {
		if !models[m.Asset] || clips[m.Asset] || m.Digest != m.Asset || !digestID.MatchString(m.Asset) || (m.Type != "model/gltf-binary" && m.Type != "model/gltf+json") || m.Size <= 0 || m.Size > 32<<20 || !record(m.original) {
			return ErrInvalid
		}
		delete(models, m.Asset)
	}
	if len(models) > 0 {
		return ErrInvalid
	}
	for _, c := range v.Media.Clips {
		m := projectsync.Metadata{MIME: c.Type, Size: c.Size, Hash: c.Digest}
		if !clips[c.Asset] || (clipDigests[c.Asset] != "" && clipDigests[c.Asset] != c.Digest) || !m.Valid("video-"+c.Asset) || !record(c.original) {
			return ErrInvalid
		}
		delete(clips, c.Asset)
	}
	slots := map[string]bool{}
	for _, t := range v.Media.Tracks {
		// The account transport uses "audio" where the editor uses "soundtrack".
		slot := strings.Replace(t.Slot, "soundtrack", "audio", 1)
		mix := t.Mix
		if strings.HasPrefix(t.Slot, "audio") || !projectsync.AudioSlot(slot) || slots[slot] ||
			!mix.Approved || mix.Gain == nil || mix.Muted == nil || mix.Start == nil ||
			mix.TrimStart == nil || mix.TrimEnd == nil || mix.FadeIn == nil || mix.FadeOut == nil {
			return ErrInvalid
		}
		m := projectsync.Metadata{
			AudioMix: projectsync.AudioMix{
				Approved: mix.Approved, Start: *mix.Start, TrimStart: *mix.TrimStart, TrimEnd: *mix.TrimEnd,
				FadeIn: *mix.FadeIn, FadeOut: *mix.FadeOut, Pan: mix.Pan, PolarityInverted: mix.PolarityInverted, EQ: mix.EQ, GainCurve: mix.GainCurve, PanCurve: mix.PanCurve,
			},
			Gain: *mix.Gain, Muted: *mix.Muted, Name: t.Name, MIME: t.Type, Size: t.Size, Hash: t.Digest,
		}
		if !m.Valid(slot) || !record(t.original) {
			return ErrInvalid
		}
		slots[slot] = true
	}
	if len(inventory) != len(v.Parts) {
		return ErrInvalid
	}
	for sum, f := range inventory {
		parts := v.Parts[sum]
		if len(parts) != (f.Size+partSize-1)/partSize {
			return ErrInvalid
		}
		for _, part := range parts {
			if !digestID.MatchString(part) {
				return ErrInvalid
			}
		}
	}
	return nil
}
