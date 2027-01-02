package publishingarchive

import (
	"archive/zip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"unicode/utf8"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

// ManualAlbumArchiveManifest identifies the exact ordered, local artifact
// included in the archive. Files are positional safe names; the matching
// album frame provides its source page, MIME, dimensions, hash and alt text.
// The caption digest binds caption.txt's exact bytes. This is not a delivery
// approval, receipt, or proof of authorisation to share the archive.
type ManualAlbumArchiveManifest struct {
	Version       int                      `json:"version"`
	Album         core.ManualAlbumManifest `json:"album"`
	Files         []string                 `json:"files"`
	CaptionSHA256 string                   `json:"captionSha256"`
}

// WriteManualAlbumArtifactArchive is an internal byte-materialization helper.
// The caller must separately establish the authenticated delivery, immutable
// caption and artifact identity, current review/source and manual handoff
// permission before calling. Do not wire this directly to an HTTP route.
// PNG/JPEG bytes are already compressed and are stored without recompression;
// this also makes repeated validated materializations deterministic and bounded.
func WriteManualAlbumArtifactArchive(w io.Writer, a core.ManualAlbum, caption string) error {
	if len(caption) > 32000 || !utf8.ValidString(caption) {
		return core.ErrInvalid
	}
	if w == nil {
		return core.ErrInvalid
	}
	manifest, err := core.ValidatedManualAlbumManifest(a)
	if err != nil {
		return err
	}
	captionDigest := sha256.Sum256([]byte(caption))
	archive := ManualAlbumArchiveManifest{Version: 1, Album: manifest, CaptionSHA256: hex.EncodeToString(captionDigest[:])}
	for i, frame := range manifest.Frames {
		ext := "png"
		if frame.Kind == "image/jpeg" {
			ext = "jpg"
		}
		archive.Files = append(archive.Files, fmt.Sprintf("%02d.%s", i+1, ext))
	}
	raw, err := json.MarshalIndent(archive, "", "  ")
	if err != nil {
		return err
	}
	zw := zip.NewWriter(w)
	// File names are never derived from project names, alt text or caption.
	add := func(name string, data []byte) error {
		entry, err := zw.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Store})
		if err != nil {
			return err
		}
		n, err := entry.Write(data)
		if err == nil && n != len(data) {
			return io.ErrShortWrite
		}
		return err
	}
	if err = add("manifest.json", raw); err != nil {
		return err
	}
	if err = add("caption.txt", []byte(caption)); err != nil {
		return err
	}
	for i, name := range archive.Files {
		frame, ok := a.Frame(i)
		if !ok {
			return core.ErrMedia
		}
		if err = add(name, frame); err != nil {
			return err
		}
	}
	return zw.Close()
}
