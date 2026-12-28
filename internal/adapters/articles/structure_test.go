package articles

import (
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/domain/articles"
)

func TestPageAndGroupPersistence(t *testing.T) {
	now := start
	path := filepath.Join(t.TempDir(), "structure.db")
	c := setup(t, path, &now, nil)
	original := articles.Article{Summary: articles.Summary{ID: "example", Kind: "book", CMS: "manual", Zone: "UTC", Locale: "fr", Title: "Atelier"},
		Blocks: []articles.Block{{ID: "page1", Kind: "h2", Text: "Écriture", Print: &articles.PrintBlock{Part: "body", Division: "Langues", PageTitle: "Accents"}, Groups: []articles.BlockGroup{{ID: "layout", Name: "Exemples"}, {ID: "sample", Name: "Pratique"}}}}}
	saved := c.read("PUT", "/example", original)
	c.db.Close()
	c = setup(t, path, &now, nil)
	if got := c.read("GET", "/example", nil); !reflect.DeepEqual(saved.Blocks, got.Blocks) {
		t.Fatal("lost page, part or group metadata")
	}
	for _, g := range [][]articles.BlockGroup{
		{{ID: "bad id", Name: "A"}},
		{{ID: "a", Name: "A"}, {ID: "a", Name: "B"}},
		{{ID: "empty", Name: "  "}},
		{{ID: "name", Name: strings.Repeat("x", 61)}},
		{{ID: "a", Name: "A"}, {ID: "b", Name: "B"}, {ID: "c", Name: "C"}, {ID: "d", Name: "D"}, {ID: "e", Name: "E"}},
	} {
		saved.Blocks[0].Groups = g
		c.call("PUT", "/example", saved, 400)
	}
	saved.Blocks[0].Groups = nil
	saved.Blocks[0].Print.PageTitle = "Bad\nTitle"
	c.call("PUT", "/example", saved, 400)
	saved.Blocks[0].Print.PageTitle = ""
	saved.Blocks[0].Print.Division = strings.Repeat("é", 101)
	c.call("PUT", "/example", saved, 400)
}
