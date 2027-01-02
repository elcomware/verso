package publishing

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/color"
	"image/jpeg"
	"strings"
	"testing"
)

func archiveAlbum(t *testing.T) ManualAlbum {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 5, 5))
	img.SetRGBA(0, 0, color.RGBA{R: 120, A: 255})
	var b bytes.Buffer
	if err := jpeg.Encode(&b, img, nil); err != nil {
		t.Fatal(err)
	}
	inputs := []ManualAlbumInput{
		{PageID: "cover", Alt: "First page, école", Image: albumPNG(t, color.RGBA{G: 60, A: 255})},
		{PageID: "slide_two", Alt: "A second page.", Image: "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(b.Bytes())},
	}
	a, err := FreezeManualAlbum(ManualAlbumSource{ProjectID: "test", Revision: 6, PageIDs: []string{"cover", "slide_two"}}, inputs)
	if err != nil {
		t.Fatal(err)
	}
	return a
}

func TestManualAlbumValidationRejectsCorruptFrozenBytes(t *testing.T) {
	for _, mutate := range []func(*ManualAlbum){
		func(a *ManualAlbum) { *a = ManualAlbum{} },
		func(a *ManualAlbum) { a.frames[1][0] = 0 },
		func(a *ManualAlbum) { a.manifest.Frames[0].Alt = "changed" },
		func(a *ManualAlbum) { a.frames = a.frames[:1] },
		func(a *ManualAlbum) { a.manifest.Proof = strings.Repeat("0", 64) },
	} {
		a := archiveAlbum(t)
		mutate(&a)
		if _, err := ValidatedManualAlbumManifest(a); err != ErrMedia {
			t.Fatalf("corrupt album accepted: %v", err)
		}
	}
}
