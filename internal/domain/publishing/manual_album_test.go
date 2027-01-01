package publishing

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/color"
	"image/png"
	"slices"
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

func TestManualAlbumProofAndImmutableFrames(t *testing.T) {
	a := albumPNG(t, color.RGBA{R: 90, A: 255})
	b := albumPNG(t, color.RGBA{B: 90, A: 255})
	source := ManualAlbumSource{ProjectID: "carousel", Revision: 12, PageIDs: []string{"cover", "second"}}
	inputs := []ManualAlbumInput{{PageID: "cover", Alt: "Cover", Image: a}, {PageID: "second", Alt: "Second", Image: b}}
	frozen, err := FreezeManualAlbum(source, inputs)
	if err != nil {
		t.Fatal(err)
	}
	m := frozen.Manifest()
	if !ValidManualAlbumProof(m.Proof) || m.Version != 1 || len(m.Frames) != 2 || m.TotalBytes != m.Frames[0].Bytes+m.Frames[1].Bytes || m.Frames[0].Width != 3 || m.Frames[0].Height != 2 || m.Frames[0].SHA256 == m.Frames[1].SHA256 {
		t.Fatalf("invalid manifest: %+v", m)
	}
	data, ok := frozen.Frame(0)
	if !ok || len(data) == 0 {
		t.Fatal("missing frame")
	}
	data[0] = 0
	again, _ := frozen.Frame(0)
	if again[0] == 0 {
		t.Fatal("frame mutation escaped")
	}
	if _, ok := frozen.Frame(-1); ok {
		t.Fatal("negative frame")
	}
	if _, ok := frozen.Frame(2); ok {
		t.Fatal("out of range")
	}
	m.Source.PageIDs[0] = "changed"
	m.Frames[0].Alt = "changed"
	source.PageIDs[0] = "changed"
	if got := frozen.Manifest(); got.Frames[0].Alt != "Cover" || got.Source.PageIDs[0] != "cover" {
		t.Fatal("manifest mutation escaped")
	}
	source.PageIDs = []string{"cover", "second"}
	base := frozen.Manifest().Proof
	for name, change := range map[string]func(*ManualAlbumSource, []ManualAlbumInput){
		"alt":      func(_ *ManualAlbumSource, rows []ManualAlbumInput) { rows[0].Alt = "Revised" },
		"bytes":    func(_ *ManualAlbumSource, rows []ManualAlbumInput) { rows[0].Image = b },
		"revision": func(s *ManualAlbumSource, _ []ManualAlbumInput) { s.Revision++ },
		"order": func(s *ManualAlbumSource, rows []ManualAlbumInput) {
			s.PageIDs = []string{"second", "cover"}
			rows[0], rows[1] = rows[1], rows[0]
		},
	} {
		t.Run(name, func(t *testing.T) {
			copySource := source
			copySource.PageIDs = slices.Clone(source.PageIDs)
			rows := slices.Clone(inputs)
			change(&copySource, rows)
			result, err := FreezeManualAlbum(copySource, rows)
			if err != nil || result.Manifest().Proof == base {
				t.Fatalf("proof did not bind %s: %v", name, err)
			}
		})
	}
}

func TestManualAlbumRejectsInvalidSourceAndMedia(t *testing.T) {
	uri := albumPNG(t, color.RGBA{G: 90, A: 255})
	source := ManualAlbumSource{ProjectID: "carousel", Revision: 1, PageIDs: []string{"cover", "second"}}
	inputs := []ManualAlbumInput{{PageID: "cover", Alt: "Cover", Image: uri}, {PageID: "second", Alt: "Second", Image: uri}}
	for name, change := range map[string]func(*ManualAlbumSource, []ManualAlbumInput){
		"invalid project":  func(s *ManualAlbumSource, _ []ManualAlbumInput) { s.ProjectID = "../other" },
		"invalid revision": func(s *ManualAlbumSource, _ []ManualAlbumInput) { s.Revision = 0 },
		"wrong order":      func(_ *ManualAlbumSource, r []ManualAlbumInput) { r[0], r[1] = r[1], r[0] },
		"duplicate page": func(s *ManualAlbumSource, r []ManualAlbumInput) {
			s.PageIDs[1] = s.PageIDs[0]
			r[1].PageID = r[0].PageID
		},
		"unmatched page": func(_ *ManualAlbumSource, r []ManualAlbumInput) { r[1].PageID = "other" },
		"mislabeled bytes": func(_ *ManualAlbumSource, r []ManualAlbumInput) {
			r[1].Image = strings.Replace(uri, "image/png", "image/jpeg", 1)
		},
		"truncated bytes": func(_ *ManualAlbumSource, r []ManualAlbumInput) { r[1].Image = uri[:len(uri)-16] },
		"unsupported type": func(_ *ManualAlbumSource, r []ManualAlbumInput) {
			r[1].Image = strings.Replace(uri, "image/png", "image/gif", 1)
		},
		"invalid alt":   func(_ *ManualAlbumSource, r []ManualAlbumInput) { r[1].Alt = "\xff" },
		"oversized alt": func(_ *ManualAlbumSource, r []ManualAlbumInput) { r[1].Alt = strings.Repeat("é", 4001) },
	} {
		t.Run(name, func(t *testing.T) {
			s := source
			s.PageIDs = slices.Clone(s.PageIDs)
			r := slices.Clone(inputs)
			change(&s, r)
			if _, err := FreezeManualAlbum(s, r); err == nil {
				t.Fatal("accepted invalid album")
			}
		})
	}
	s := source
	s.PageIDs = s.PageIDs[:1]
	if _, err := FreezeManualAlbum(s, inputs[:1]); err != ErrMedia {
		t.Fatalf("single album: %v", err)
	}
	var many []ManualAlbumInput
	s.PageIDs = nil
	for _, id := range []string{"p1", "p2", "p3", "p4", "p5", "p6"} {
		s.PageIDs = append(s.PageIDs, id)
		many = append(many, ManualAlbumInput{PageID: id, Image: uri})
	}
	if _, err := FreezeManualAlbum(s, many); err != ErrMedia {
		t.Fatalf("oversized album: %v", err)
	}
	// Valid PNG followed by bytes is still a decoded image. The bounds apply
	// to all stored original bytes, not only the decoding prefix.
	raw, _ := base64.StdEncoding.DecodeString(strings.Split(uri, ",")[1])
	padded := make([]byte, MaxImage+1)
	copy(padded, raw)
	over := "data:image/png;base64," + base64.StdEncoding.EncodeToString(padded)
	inputs[1].Image = over
	if _, err := FreezeManualAlbum(source, inputs); err != ErrMedia {
		t.Fatalf("oversized frame: %v", err)
	}
	full := "data:image/png;base64," + base64.StdEncoding.EncodeToString(padded[:MaxImage])
	s.PageIDs = s.PageIDs[:5]
	for i := 0; i < 4; i++ {
		many[i].Image = full
	}
	if _, err := FreezeManualAlbum(s, many[:5]); err != ErrMedia {
		t.Fatalf("oversized aggregate: %v", err)
	}
}
