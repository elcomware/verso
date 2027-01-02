package publishingarchive

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	core "github.com/elcomware/verso/internal/domain/publishing"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"io"
	"strings"
	"testing"
)

func albumPNG(t *testing.T, c color.RGBA) string {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 3, 2))
	img.SetRGBA(0, 0, c)
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(b.Bytes())
}

func archiveAlbum(t *testing.T) core.ManualAlbum {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 5, 5))
	img.SetRGBA(0, 0, color.RGBA{R: 120, A: 255})
	var b bytes.Buffer
	if err := jpeg.Encode(&b, img, nil); err != nil {
		t.Fatal(err)
	}
	inputs := []core.ManualAlbumInput{
		{PageID: "cover", Alt: "First page, école", Image: albumPNG(t, color.RGBA{G: 60, A: 255})},
		{PageID: "slide_two", Alt: "A second page.", Image: "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(b.Bytes())},
	}
	a, err := core.FreezeManualAlbum(core.ManualAlbumSource{ProjectID: "test", Revision: 6, PageIDs: []string{"cover", "slide_two"}}, inputs)
	if err != nil {
		t.Fatal(err)
	}
	return a
}

func TestManualAlbumArtifactArchiveExactOrderedBytes(t *testing.T) {
	a := archiveAlbum(t)
	caption := "  Keep exact spacing and accents.\nLomé\n"
	var b, again, changed bytes.Buffer
	if err := WriteManualAlbumArtifactArchive(&b, a, caption); err != nil {
		t.Fatal(err)
	}
	if err := WriteManualAlbumArtifactArchive(&again, a, caption); err != nil || !bytes.Equal(b.Bytes(), again.Bytes()) {
		t.Fatalf("nondeterministic archive: %v", err)
	}
	if err := WriteManualAlbumArtifactArchive(&changed, a, caption+"x"); err != nil || bytes.Equal(b.Bytes(), changed.Bytes()) {
		t.Fatalf("caption not bound: %v", err)
	}
	r, err := zip.NewReader(bytes.NewReader(b.Bytes()), int64(b.Len()))
	if err != nil {
		t.Fatal(err)
	}
	expected := []string{"manifest.json", "caption.txt", "01.png", "02.jpg"}
	if len(r.File) != len(expected) {
		t.Fatalf("files: %d", len(r.File))
	}
	contents := map[string][]byte{}
	for i, f := range r.File {
		if f.Name != expected[i] || f.Method != zip.Store {
			t.Fatalf("unexpected file: %s", f.Name)
		}
		src, err := f.Open()
		if err != nil {
			t.Fatal(err)
		}
		data, err := io.ReadAll(src)
		src.Close()
		if err != nil {
			t.Fatal(err)
		}
		contents[f.Name] = data
	}
	if string(contents["caption.txt"]) != caption {
		t.Fatal("caption bytes changed")
	}
	var m ManualAlbumArchiveManifest
	if err := json.Unmarshal(contents["manifest.json"], &m); err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256([]byte(caption))
	if m.Version != 1 || m.Album.Proof != a.Manifest().Proof || m.CaptionSHA256 != hex.EncodeToString(sum[:]) || len(m.Files) != 2 || m.Files[0] != "01.png" || m.Files[1] != "02.jpg" {
		t.Fatalf("invalid archive manifest: %+v", m)
	}
	for i, f := range m.Album.Frames {
		frame, _ := a.Frame(i)
		if !bytes.Equal(contents[m.Files[i]], frame) {
			t.Fatalf("frame %d changed", i)
		}
		digest := sha256.Sum256(frame)
		if f.SHA256 != hex.EncodeToString(digest[:]) || f.PageID != a.Manifest().Source.PageIDs[i] || f.Alt != a.Manifest().Frames[i].Alt {
			t.Fatalf("invalid frame association %d", i)
		}
	}
}

type failedArchiveWriter struct{}

func (failedArchiveWriter) Write([]byte) (int, error) { return 0, io.ErrClosedPipe }

func TestManualAlbumArtifactArchiveFailClosed(t *testing.T) {
	for _, caption := range []string{strings.Repeat("é", 16001), "\xff"} {
		var b bytes.Buffer
		if err := WriteManualAlbumArtifactArchive(&b, archiveAlbum(t), caption); !errors.Is(err, core.ErrInvalid) || b.Len() != 0 {
			t.Fatalf("caption accepted: %v, %d bytes", err, b.Len())
		}
	}
	var b bytes.Buffer
	if err := WriteManualAlbumArtifactArchive(&b, core.ManualAlbum{}, "Hello"); !errors.Is(err, core.ErrMedia) || b.Len() != 0 {
		t.Fatalf("invalid frozen album emitted bytes: %v, %d", err, b.Len())
	}
	if err := WriteManualAlbumArtifactArchive(failedArchiveWriter{}, archiveAlbum(t), "Hello"); !errors.Is(err, io.ErrClosedPipe) {
		t.Fatalf("writer error suppressed: %v", err)
	}
}
