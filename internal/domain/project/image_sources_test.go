package project

import (
	"strings"
	"testing"
)

func TestImageSources(t *testing.T) {
	r := ImageSource{Digest: strings.Repeat("a", 64), Working: strings.Repeat("b", 64), MIME: "image/png", Size: 256, Revision: 1, Clearance: "relink"}
	if !validImages([]ImageSource{r}) {
		t.Fatal("valid relink")
	}
	for _, change := range []func(*ImageSource){func(v *ImageSource) { v.Digest = "../file" }, func(v *ImageSource) { v.Revision = 0 }, func(v *ImageSource) { v.Size = 21 << 20 }, func(v *ImageSource) { v.MIME = "image/svg+xml" }, func(v *ImageSource) { v.Clearance = "public" }, func(v *ImageSource) { v.Author = strings.Repeat("é", 1025) }} {
		v := r
		change(&v)
		if validImages([]ImageSource{v}) {
			t.Fatal("unsafe image reference")
		}
	}
}
