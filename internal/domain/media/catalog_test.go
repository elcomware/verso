package media

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"
)

type resultFeed struct {
	id    string
	items []string
}

func (p resultFeed) Source() Source {
	return Source{ID: p.id, Name: p.id, Enabled: true, Licenses: []string{"public"}}
}
func (p resultFeed) Search(_ context.Context, q Query, size int) ([]Candidate, bool, error) {
	if size != 4 || q.Source != p.id || q.Page != 3 {
		return nil, false, errors.New("wrong provider query")
	}
	if p.id == "outage" {
		return nil, false, errors.New("request failed for URL with private-key")
	}
	var entries []Candidate
	for _, name := range p.items {
		width := 80
		if name == "portrait" {
			width = 10
		}
		entries = append(entries, Candidate{
			Item:  Item{Title: name, SourceURL: "source-" + name, LicenseURL: "terms", License: "CC0", Width: width, Height: 50, Thumbnail: "private-key"},
			Class: "public", Original: name, Preview: "preview-" + name,
		})
	}
	return entries, p.id == "a", nil
}

type previewStore struct{}

func (previewStore) Preview(_ context.Context, c Candidate) (string, error) {
	if strings.HasPrefix(c.Original, "broken") {
		return "", errors.New("private-key")
	}
	return "preview", nil
}
func (previewStore) Import(context.Context, Candidate) (string, int, int, error) {
	panic("unrequested import")
}
func (previewStore) Remember(c Candidate) string     { return c.Title }
func (previewStore) Lookup(string) (Candidate, bool) { panic("unrequested lookup") }

func TestMixedResultsPage(t *testing.T) {
	catalog := Catalog{
		Providers: []Provider{
			resultFeed{"a", []string{"shared", "another", "broken"}},
			resultFeed{"b", []string{"portrait", "shared", "staircase", "sky"}},
			resultFeed{"outage", nil}, resultFeed{"empty", nil},
			resultFeed{"failed-preview", []string{"broken-preview"}},
		},
		Images: previewStore{}, References: previewStore{},
	}
	result, err := catalog.Search(context.Background(), Query{"test", "all", "landscape", "public", 3})
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, item := range result.Items {
		names = append(names, item.Title)
	}
	if !slices.Equal(names, []string{"shared", "staircase", "another", "sky"}) || !result.More || len(result.Sources) != 5 {
		t.Fatalf("filtered and interleaved items = %v, more = %v, sources = %+v", names, result.More, result.Sources)
	}
	for i, want := range []string{"ok", "ok", "error", "ok", "error"} {
		s := result.Sources[i]
		if s.Status != want || s.Count != []int{2, 2, 0, 0, 0}[i] || (s.Message != "") != (i == 0 || i == 2 || i == 4) {
			t.Errorf("unexpected source %+v", s)
		}
	}
	body, err := json.Marshal(result)
	if err != nil || strings.Contains(string(body), "private-key") {
		t.Fatal("private values cannot be returned to clients")
	}
}
