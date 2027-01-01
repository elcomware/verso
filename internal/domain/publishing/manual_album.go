package publishing

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"image"
	"slices"
	"unicode/utf8"
)

const (
	ManualAlbumMaxFrames = 5
	ManualAlbumMaxBytes  = 32 << 20
	manualAlbumVersion   = 1
)

// ManualAlbumInput is only an internal staging input. No HTTP route or queue
// snapshot accepts it until delivery admission, review and handoff are atomic.
type ManualAlbumInput struct {
	PageID string
	Alt    string
	Image  string
}

// ManualAlbumSource identifies the complete, ordered saved carousel revision.
// The repository must obtain and verify this order from the workspace project.
type ManualAlbumSource struct {
	ProjectID string   `json:"projectId"`
	Revision  int64    `json:"revision"`
	PageIDs   []string `json:"pageIds"`
}

type ManualAlbumFrame struct {
	PageID string `json:"pageId"`
	Alt    string `json:"alt"`
	Kind   string `json:"kind"`
	Bytes  int    `json:"bytes"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
	SHA256 string `json:"sha256"`
}

type ManualAlbumManifest struct {
	Version    int                `json:"version"`
	Source     ManualAlbumSource  `json:"source"`
	Frames     []ManualAlbumFrame `json:"frames"`
	TotalBytes int                `json:"totalBytes"`
	Proof      string             `json:"proof,omitempty"`
}

// An immutable local rendering artifact, not an approval, delivery or grant.
// The final delivery proof must separately bind target, caption, audience,
// time, consent and this exact ordered artifact.
type ManualAlbum struct {
	manifest ManualAlbumManifest
	frames   [][]byte
}

func (a ManualAlbum) Manifest() ManualAlbumManifest {
	m := a.manifest
	m.Source.PageIDs = slices.Clone(m.Source.PageIDs)
	m.Frames = slices.Clone(m.Frames)
	return m
}

func (a ManualAlbum) Frame(slot int) ([]byte, bool) {
	if slot < 0 || slot >= len(a.frames) {
		return nil, false
	}
	return bytes.Clone(a.frames[slot]), true
}

// FreezeManualAlbum validates actual decoded PNG/JPEG bytes, not image
// headers alone. The ordered source IDs, original media bytes and descriptions
// are all part of the canonical server-created proof.
func FreezeManualAlbum(source ManualAlbumSource, inputs []ManualAlbumInput) (ManualAlbum, error) {
	if !validID.MatchString(source.ProjectID) || source.Revision <= 0 || len(source.PageIDs) != len(inputs) {
		return ManualAlbum{}, ErrApproval
	}
	if len(inputs) < 2 || len(inputs) > ManualAlbumMaxFrames {
		return ManualAlbum{}, ErrMedia
	}
	seen := make(map[string]bool, len(inputs))
	for i, input := range inputs {
		if !validID.MatchString(input.PageID) || seen[input.PageID] || input.PageID != source.PageIDs[i] {
			return ManualAlbum{}, ErrApproval
		}
		seen[input.PageID] = true
		if len(input.Alt) > 8000 || !utf8.ValidString(input.Alt) {
			return ManualAlbum{}, ErrMedia
		}
	}
	source.PageIDs = slices.Clone(source.PageIDs)
	a := ManualAlbum{manifest: ManualAlbumManifest{Version: manualAlbumVersion, Source: source}}
	for _, input := range inputs {
		kind, data, err := imageData(input.Image)
		if err != nil {
			return ManualAlbum{}, ErrMedia
		}
		a.manifest.TotalBytes += len(data)
		if a.manifest.TotalBytes > ManualAlbumMaxBytes {
			return ManualAlbum{}, ErrMedia
		}
		config, _, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil {
			return ManualAlbum{}, ErrMedia
		}
		digest := sha256.Sum256(data)
		a.manifest.Frames = append(a.manifest.Frames, ManualAlbumFrame{PageID: input.PageID, Alt: input.Alt,
			Kind: kind, Bytes: len(data), Width: config.Width, Height: config.Height, SHA256: hex.EncodeToString(digest[:])})
		a.frames = append(a.frames, data)
	}
	// Proof is computed over the complete canonical manifest without the
	// proof field itself. Never accept a proof supplied by a client.
	raw, err := json.Marshal(a.manifest)
	if err != nil {
		return ManualAlbum{}, err
	}
	proof := sha256.Sum256(raw)
	a.manifest.Proof = hex.EncodeToString(proof[:])
	return a, nil
}

func ValidManualAlbumProof(proof string) bool {
	return validProof.MatchString(proof)
}
