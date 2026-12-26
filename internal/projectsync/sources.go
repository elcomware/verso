package projectsync

import (
	"context"
	"errors"
	"math"
	"regexp"
	"strings"

	"github.com/elcomware/social-studio/internal/project"
)

var (
	ErrQuota    = errors.New("account storage is full")
	ErrAccess   = errors.New("sync access has ended")
	ErrTransfer = errors.New("source transfer interrupted")
)

const Chunk = 256 << 10
const MaxEnvelope = 360 << 10

// AudioMix belongs to the immutable original, so resuming an interrupted
// transfer with different edit settings cannot silently combine two mixes.
// Older soundtrack records carry only gain and mute, without an attestation.
type AudioMix struct {
	Approved  bool    `json:"approved,omitempty"`
	Start     float64 `json:"start,omitempty"`
	TrimStart float64 `json:"trimStart,omitempty"`
	TrimEnd   float64 `json:"trimEnd,omitempty"`
	FadeIn    float64 `json:"fadeIn,omitempty"`
	FadeOut   float64 `json:"fadeOut,omitempty"`
}

func (mix AudioMix) valid(slot string) bool {
	if mix == (AudioMix{}) {
		return slot == "audio"
	}
	if !mix.Approved || mix.TrimStart+mix.TrimEnd >= 600 {
		return false
	}
	for _, value := range [...]float64{mix.Start, mix.TrimStart, mix.TrimEnd, mix.FadeIn, mix.FadeOut} {
		if value < 0 || value > 600 || math.IsNaN(value) {
			return false
		}
	}
	return true
}

// Metadata describes one immutable original. Hash covers the ordered binary
// SHA-256 digests of its pieces, so a phone can verify it in bounded memory.
type Metadata struct {
	AudioMix
	Size  int     `json:"size"`
	Hash  string  `json:"hash"`
	MIME  string  `json:"mime"`
	Gain  float64 `json:"gain"`
	Muted bool    `json:"muted"`
}
type Piece struct {
	Metadata
	Next int    `json:"next"`
	Data []byte `json:"data,omitempty"`
	// Per-transfer consent is never stored alongside the mix or replayed on restore.
	ShareAudio bool `json:"shareAudio,omitempty"`
}
type Sources interface {
	Source(context.Context, string, string, int, int64, *Piece) (Piece, error)
}

var digest = regexp.MustCompile("^[0-9a-f]{64}$")

func AudioSlot(slot string) bool { return slot == "audio" || slot == "voice" }
func ValidSlot(slot string) bool {
	return AudioSlot(slot) || strings.HasPrefix(slot, "video-") && project.ValidID(slot[6:])
}
func (m Metadata) Count() int { return (m.Size + Chunk - 1) / Chunk }
func (m Metadata) Valid(slot string) bool {
	if !ValidSlot(slot) || m.Size < 1 || !digest.MatchString(m.Hash) || m.Gain < 0 || m.Gain > 1 || math.IsNaN(m.Gain) {
		return false
	}
	if AudioSlot(slot) {
		if !m.AudioMix.valid(slot) {
			return false
		}
		switch m.MIME {
		case "audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/mp4", "audio/aac", "audio/ogg", "audio/webm", "audio/flac":
			return m.Size <= 50<<20
		}
		return false
	}
	return m.AudioMix == (AudioMix{}) && m.Size <= 200000000 && (m.MIME == "video/mp4" || m.MIME == "video/webm" || m.MIME == "video/quicktime") && m.Gain == 0 && !m.Muted
}
func (p Piece) Fits(slot string, index int) bool {
	return p.Valid(slot) && index >= 0 && index < p.Count() && len(p.Data) == min(Chunk, p.Size-index*Chunk)
}

// Keep legacy soundtrack clients working. They cannot attest to usage
// rights, so restored pre-mixer tracks always require approval before export.
func (p Piece) CanUpload(slot string, index int) bool {
	return p.Fits(slot, index) && p.ShareAudio == (p.AudioMix != (AudioMix{}))
}
func (s *Service) Source(ctx context.Context, id, slot string, index int, p *Piece) (Piece, error) {
	if !project.ValidID(id) || !ValidSlot(slot) || index < -1 || index >= 800 || p != nil && !p.CanUpload(slot, index) {
		return Piece{}, project.ErrInvalid
	}
	remote, ok := s.Remote.(Sources)
	if !ok {
		return Piece{}, project.ErrMissing
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.Local.Changes(ctx, id)
	if err != nil {
		return Piece{}, err
	}
	state := rows[id]
	if !state.Enabled || state.Current == 0 {
		return Piece{}, project.ErrMissing
	}
	if state.Cloud < 1 || state.Local != state.Current {
		return Piece{}, project.ErrConflict
	}
	return remote.Source(ctx, id, slot, index, state.Cloud, p)
}
