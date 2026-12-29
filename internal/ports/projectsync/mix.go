package projectsync

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"slices"
	"strings"
)

// These are the account-side IDs. Keep the original audio and voice paths
// so projects uploaded with the two-track editor can still be opened.
var audioSlots = [...]string{
	"audio", "voice", "effects",
	"audio-2", "voice-2", "effects-2",
	"audio-3", "voice-3", "effects-3",
	"audio-4", "voice-4", "effects-4",
}

func AudioSlot(slot string) bool { return slices.Contains(audioSlots[:], slot) }
func PendingSlot(slot string) bool {
	s, ok := strings.CutPrefix(slot, "pending-")
	return ok && AudioSlot(s)
}

// Only the upload cursor of a pending file can be read. Bytes become
// available through their final track paths after the manifest commits.
func ValidPart(slot string, part int, put bool) bool {
	if slot == "mix" {
		return part == 0
	}
	maxParts := 800
	if AudioSlot(slot) || PendingSlot(slot) {
		maxParts = (maxAudioBytes + Chunk - 1) / Chunk
	}
	if !ValidSlot(slot) || part < -1 || part >= maxParts {
		return false
	}
	if put {
		return part >= 0
	}
	return part == -1 || !PendingSlot(slot)
}

type MixTrack struct {
	Slot string `json:"slot"`
	Metadata
}

// The supplied version is the version the sender reviewed. A publication
// describes the complete desired audio mix, including intentional removals.
type MixManifest struct {
	Version    string     `json:"version"`
	Tracks     []MixTrack `json:"tracks"`
	Published  bool       `json:"published"`
	ShareAudio bool       `json:"shareAudio,omitempty"`
}

func NewMix(tracks []MixTrack, published bool) MixManifest {
	m := MixManifest{Tracks: append([]MixTrack{}, tracks...), Published: published}
	slices.SortFunc(m.Tracks, func(a, b MixTrack) int {
		return slices.Index(audioSlots[:], a.Slot) - slices.Index(audioSlots[:], b.Slot)
	})
	data, _ := json.Marshal(m)
	sum := sha256.Sum256(data)
	m.Version = hex.EncodeToString(sum[:])
	return m
}

func (m *MixManifest) Valid(put bool) bool {
	if m == nil || !digest.MatchString(m.Version) || m.ShareAudio != put || m.Tracks == nil || len(m.Tracks) > len(audioSlots) {
		return false
	}
	seen := map[string]bool{}
	for _, t := range m.Tracks {
		// Pre-mixer originals can be retrieved manually, but a complete
		// account mix requires a rights decision for each recording.
		if seen[t.Slot] || !AudioSlot(t.Slot) || !t.Valid(t.Slot) || ((put || m.Published) && !t.Approved) {
			return false
		}
		seen[t.Slot] = true
	}
	return put || m.Version == NewMix(m.Tracks, m.Published).Version
}

// The mix endpoint uses its own bounded JSON object, with no piece data.
// Select the representation before decoding to reject unknown fields.
func (p *Piece) Wire(slot string) any {
	if slot == "mix" {
		if p.Manifest == nil {
			p.Manifest = new(MixManifest)
		}
		return p.Manifest
	}
	return p
}
