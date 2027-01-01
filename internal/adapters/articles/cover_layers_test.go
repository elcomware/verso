package articles

import (
	"bytes"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/elcomware/verso/internal/domain/articles"
)

func TestCoverLayersAcrossRestart(t *testing.T) {
	now := start
	path := filepath.Join(t.TempDir(), "covers.db")
	client := setup(t, path, &now, nil)
	shade := 32
	c := articles.BookCover{
		FrontPhoto: localPhoto(t, 48, 72), FrontPhotoShade: &shade,
		ISBN:      "9780306406157",
		Positions: map[string]articles.CoverBounds{"title": {X: 12, Y: 32, W: 76, H: 31}, "isbn": {X: 64, Y: 80, W: 28, H: 16}},
		Template:  "atlas", Font: "serif", Align: "center", Graphic: "mountains", Front: "#112233", Back: "#112233", Spine: "#332211",
		Ink: "#ffffff", BackInk: "#ffffee", SpineInk: "#ffffff", Accent: "#12A478", SpineMM: 18, Scale: 100,
		Elements: []articles.CoverElement{
			{Panel: "back", Kind: "text", X: 22, Y: 22, W: 42, H: 12, Ink: "#223344", Size: 33, Text: "An introduction\n2026"},
			{Panel: "front", Kind: "photo", X: 10, Y: 45, W: 80, H: 33, Ink: "#223344", Size: 23, Text: "Forest", Src: localPhoto(t, 4, 8)},
			{Panel: "spine", Kind: "rule", X: 24, Y: 40, W: 5, H: 20, Ink: "#6744BB", Size: 20},
		},
	}
	b := articles.Article{Summary: articles.Summary{ID: "wrap", Kind: "book", Locale: "en", Title: "A field guide", CMS: "manual", Zone: "Africa/Lome",
		Layout: &articles.BookLayout{Columns: 2, Style: "classic", Paper: "A4", Accent: "#121212", Cover: &c}},
		Blocks: []articles.Block{{ID: "intro", Kind: "paragraph", Text: "Beginning"}}}
	saved := client.read("PUT", "/wrap", b)
	client.db.Close()
	client = setup(t, path, &now, nil)
	got := client.read("GET", "/wrap", nil)
	if !reflect.DeepEqual(saved, got) || !reflect.DeepEqual(*got.Layout.Cover, c) {
		t.Fatal("cover changes lost")
	}
	list := client.call("GET", "", nil, 200)
	if bytes.Contains(list, []byte("base64")) || !bytes.Contains(list, []byte("An introduction")) {
		t.Fatal("preview listing leaked the photo or lost text")
	}
	for _, code := range []string{"9780306406158", "9790000000001", "123", "97800000000AA"} {
		got.Layout.Cover.ISBN = code
		client.call("PUT", "/wrap", got, 400)
	}
	got.Layout.Cover.ISBN = c.ISBN
	got.Layout.Cover.FrontPhoto = "https://invalid.test/photo.jpg"
	client.call("PUT", "/wrap", got, 400)
	got.Layout.Cover.FrontPhoto = c.FrontPhoto
	badShade := 71
	got.Layout.Cover.FrontPhotoShade = &badShade
	client.call("PUT", "/wrap", got, 400)
	got.Layout.Cover.FrontPhotoShade = c.FrontPhotoShade
	for _, invalid := range []map[string]articles.CoverBounds{
		{"isbn": {X: 1, Y: 2, W: 1, H: 1}},
		{"unknown": {X: 1, Y: 2, W: 20, H: 20}},
		{"blurb": {X: 90, Y: 1, W: 50, H: 50}},
		{"title": {X: 10, Y: -1, W: 1, H: 20}},
	} {
		got.Layout.Cover.Positions = invalid
		client.call("PUT", "/wrap", got, 400)
	}
	got.Layout.Cover.Positions = c.Positions
	for _, damage := range []func(*articles.CoverElement){
		func(item *articles.CoverElement) { item.Src = "https://invalid.test/image.png" },
		func(item *articles.CoverElement) { item.Kind = "svg" },
		func(item *articles.CoverElement) { item.W = 101 },
		func(item *articles.CoverElement) { item.Panel = "other" },
		func(item *articles.CoverElement) { item.Y = 99 },
		func(item *articles.CoverElement) { item.Ink = "#f00" },
	} {
		item := &got.Layout.Cover.Elements[1]
		old := *item
		damage(item)
		client.call("PUT", "/wrap", got, 400)
		*item = old
	}
	for len(got.Layout.Cover.Elements) < 25 {
		got.Layout.Cover.Elements = append(got.Layout.Cover.Elements, c.Elements[0])
	}
	client.call("PUT", "/wrap", got, 400)
}
