package articles

import (
	"path/filepath"
	"reflect"
	"strconv"
	"testing"
)

func TestPrintBookReopenAndBounds(t *testing.T) {
	now := start
	path := filepath.Join(t.TempDir(), "books.db")
	client := setup(t, path, &now, nil)
	l := bookLayout{Columns: 2, Accent: "#195743", Author: "The editors", Style: "modern", Contents: true, Paper: "A5"}
	b := article{summary: summary{ID: "guide", Kind: "book", Locale: "fr", Title: "Guide", CMS: "manual", Zone: "Africa/Lome", Layout: &l}}
	for i := 0; i < 92; i++ {
		id := strconv.Itoa(i)
		if i > 0 {
			b.Blocks = append(b.Blocks, block{ID: "break" + id, Kind: "pagebreak"})
		}
		b.Blocks = append(b.Blocks, block{ID: "h" + id, Kind: "h2", Text: "Section " + id, Print: &printBlock{Part: "body", Role: "section"}}, block{ID: "p" + id, Kind: "paragraph", Text: "Exemple", Print: &printBlock{Bookmark: "Signet " + id, Mark: "circle"}})
	}
	b = client.read("PUT", "/guide", b)
	client.db.Close()
	client = setup(t, path, &now, nil)
	if got := client.read("GET", "/guide", nil); !reflect.DeepEqual(b, got) {
		t.Fatal("lost book layout, bookmark or section")
	}
	b.Layout.Columns = 4
	client.call("PUT", "/guide", b, 400)
	b.Layout.Columns = 2
	b.Blocks[0].Print.Rule = "unknown"
	client.call("PUT", "/guide", b, 400)
	old := sample("old")
	old.Layout = &l
	client.call("PUT", "/old", old, 400)
	old.Layout = nil
	old.Blocks[0].Print = &printBlock{Mark: "square"}
	client.call("PUT", "/old", old, 400)
}
