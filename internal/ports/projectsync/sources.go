package projectsync

import (
	"context"
	"errors"
	"math"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/domain/video"
)

var (
	ErrQuota    = errors.New("account storage is full")
	ErrAccess   = errors.New("sync access has ended")
	ErrTransfer = errors.New("source transfer interrupted")
)

const Chunk = 256 << 10
const MaxEnvelope = 360 << 10

// Match audioMix.ts. A 20-minute 48 kHz stereo PCM original is 230,400,044 bytes.
const maxAudioSeconds = video.MaxSeconds
const maxAudioBytes = 220 << 20

// A named comparable bool rejects non-boolean and null wire values, while
// omitempty keeps pre-polarity manifests byte-compatible on legacy bypass.
type InvertedPolarity bool

func (v *InvertedPolarity) UnmarshalJSON(raw []byte) error {
	switch string(raw) {
	case "true":
		*v = true
	case "false":
		*v = false
	default:
		return errors.New("invalid track polarity")
	}
	return nil
}

// Keep mix controls fixed within an individual transfer. Only a reviewed,
// versioned batch can change them once an original is complete.
// Older soundtrack records carry only gain and mute, without an attestation.
type AudioMix struct {
	Pan              float64          `json:"pan,omitempty"`
	PolarityInverted InvertedPolarity `json:"polarityInverted,omitempty"`
	EQ               TrackEQ          `json:"eq,omitzero"`
	GainCurve        GainCurve        `json:"gainCurve,omitzero"`
	PanCurve         PanCurve         `json:"panCurve,omitzero"`
	Approved         bool             `json:"approved,omitempty"`
	Start            float64          `json:"start,omitempty"`
	TrimStart        float64          `json:"trimStart,omitempty"`
	TrimEnd          float64          `json:"trimEnd,omitempty"`
	FadeIn           float64          `json:"fadeIn,omitempty"`
	FadeOut          float64          `json:"fadeOut,omitempty"`
}

func (mix AudioMix) valid(slot string) bool {
	if mix == (AudioMix{}) {
		return slot == "audio"
	}
	if !mix.EQ.Valid() || !mix.GainCurve.Valid() || !mix.PanCurve.Valid() || math.IsNaN(mix.Pan) || math.Abs(mix.Pan) > 1 || !mix.Approved || mix.TrimStart+mix.TrimEnd >= maxAudioSeconds {
		return false
	}
	for _, value := range [...]float64{mix.Start, mix.TrimStart, mix.TrimEnd, mix.FadeIn, mix.FadeOut} {
		if value < 0 || value > maxAudioSeconds || math.IsNaN(value) {
			return false
		}
	}
	return true
}

// Metadata describes one immutable original. Hash covers the ordered binary
// SHA-256 digests of its pieces, so a phone can verify it in bounded memory.
type Metadata struct {
	AudioMix
	Name  string  `json:"name,omitempty"`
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
	ShareAudio     bool         `json:"shareAudio,omitempty"`
	ReplacePending string       `json:"replacePending,omitempty"`
	Manifest       *MixManifest `json:"-"`
}
type Sources interface {
	Source(context.Context, string, string, int, int64, *Piece) (Piece, error)
}

var digest = regexp.MustCompile("^[0-9a-f]{64}$")

func ValidSlot(slot string) bool {
	return slot == "mix" || AudioSlot(slot) || PendingSlot(slot) || strings.HasPrefix(slot, "video-") && project.ValidID(slot[6:])
}
func (m Metadata) Count() int { return (m.Size + Chunk - 1) / Chunk }
func (m Metadata) Valid(slot string) bool {
	if !ValidSlot(slot) || slot == "mix" || m.Size < 1 || !digest.MatchString(m.Hash) || m.Gain < 0 || m.Gain > 1 || math.IsNaN(m.Gain) {
		return false
	}
	if AudioSlot(slot) || PendingSlot(slot) {
		if !m.AudioMix.valid(slot) || !m.Approved && m.Name != "" {
			return false
		}
		if utf8.RuneCountInString(m.Name) > 255 || !utf8.ValidString(m.Name) || m.Name == "." || m.Name == ".." ||
			strings.ContainsAny(m.Name, "/\\") || strings.IndexFunc(m.Name, unicode.IsControl) >= 0 {
			return false
		}
		switch m.MIME {
		case "audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/mp4", "audio/aac", "audio/ogg", "audio/webm", "audio/flac":
			return m.Size <= maxAudioBytes
		}
		return false
	}
	return m.Name == "" && m.AudioMix == (AudioMix{}) && m.Size <= 200000000 && (m.MIME == "video/mp4" || m.MIME == "video/webm" || m.MIME == "video/quicktime") && m.Gain == 0 && !m.Muted
}
func (p Piece) Fits(slot string, index int) bool {
	return p.Manifest == nil && (p.ReplacePending == "" || index == 0 && PendingSlot(slot) && digest.MatchString(p.ReplacePending)) && p.Valid(slot) && index >= 0 && index < p.Count() && len(p.Data) == min(Chunk, p.Size-index*Chunk)
}
