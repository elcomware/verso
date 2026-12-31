// Package media coordinates interactive image search. The ports have no HTTP,
// database or UI dependencies. Source URLs for importing bytes stay private.
package media

import (
	"context"
	"errors"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"
)

type Query struct {
	Text, Source, Orientation, License string
	Page                               int
}

func (q Query) Valid() bool {
	return strings.TrimSpace(q.Text) != "" && utf8.ValidString(q.Text) && utf8.RuneCountInString(q.Text) <= 100 &&
		strings.IndexFunc(q.Text, unicode.IsControl) < 0 && q.Page > 0 && q.Page <= 20 &&
		(q.Orientation == "any" || q.Orientation == "landscape" || q.Orientation == "portrait" || q.Orientation == "square") &&
		(q.License == "all" || q.License == "by" || q.License == "public" || q.License == "stock")
}

type Source struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`
	Enabled  bool     `json:"enabled"`
	Website  string   `json:"website"`
	Licenses []string `json:"licenses"`
}

type Item struct {
	ID           string `json:"id"`
	Title        string `json:"title"`
	Author       string `json:"author"`
	Source       string `json:"source"`
	SourceURL    string `json:"sourceUrl"`
	License      string `json:"license"`
	LicenseURL   string `json:"licenseUrl"`
	Attribution  string `json:"attribution"`
	Width        int    `json:"width"`
	Height       int    `json:"height"`
	Thumbnail    string `json:"thumbnail"`
	OriginalData []byte `json:"originalData,omitempty"`
	DataURL      string `json:"dataUrl,omitempty"`
}

type Candidate struct {
	Item
	Class, Preview, Original        string
	PreviewFallback, ImportFallback string
}

func (q Query) Matches(c Candidate) bool {
	if c.Title == "" || c.SourceURL == "" || c.LicenseURL == "" || c.License == "" || c.Original == "" || c.Preview == "" ||
		c.Width <= 0 || c.Height <= 0 || c.Width > 100000 || c.Height > 100000 {
		return false
	}
	switch c.Class {
	case "by", "stock":
		if c.Author == "" {
			return false
		}
	case "public":
	default:
		return false
	}
	if q.License != "all" && q.License != c.Class {
		return false
	}
	switch q.Orientation {
	case "any":
		return true
	case "landscape":
		return c.Width > c.Height
	case "portrait":
		return c.Height > c.Width
	case "square":
		return c.Width == c.Height
	}
	return false
}

type Provider interface {
	Source() Source
	Search(context.Context, Query, int) ([]Candidate, bool, error)
}

type Rendition struct {
	JPEG          string
	Width, Height int
	Original      []byte
}

type Images interface {
	Preview(context.Context, Candidate) (string, error)
	Import(context.Context, Candidate) (Rendition, error)
}

// SourceResult counts only unique, usable previews returned on this page.
// A provider with zero matches differs from one that could not be searched.
type SourceResult struct {
	ID      string `json:"id"`
	Count   int    `json:"count"`
	Status  string `json:"status"`
	Message string `json:"message,omitempty"`
}

type Result struct {
	Sources  []SourceResult `json:"sources"`
	Items    []Item         `json:"items"`
	Page     int            `json:"page"`
	More     bool           `json:"more"`
	Warnings []string       `json:"warnings"`
}

type References interface {
	Remember(Candidate) string
	Lookup(string) (Candidate, bool)
}

type Catalog struct {
	Providers  []Provider
	Images     Images
	References References
}

var (
	ErrInvalid = errors.New("Check the search phrase, source, filters and page.")
	ErrSource  = errors.New("This source is unavailable. Choose another source.")
	ErrOffline = errors.New("Online search is unavailable. Check the connection or try a different source.")
	ErrExpired = errors.New("This selection expired. Search again to refresh it.")
	ErrImage   = errors.New("The original could not be imported as a supported image. Choose another image.")
	ErrLimited = errors.New("search quota reached")
	ErrDenied  = errors.New("provider declined the request")
	ErrBusy    = errors.New("provider is busy")
)

func (catalog Catalog) Sources() []Source {
	sources := make([]Source, 0, len(catalog.Providers))
	for _, p := range catalog.Providers {
		sources = append(sources, p.Source())
	}
	return sources
}

// Resolve the entire selection before contacting any provider. A malformed
// choice must never broaden the search or disclose the query to other sources.
func (catalog Catalog) selectProviders(selection string) ([]Provider, error) {
	if selection == "all" {
		return catalog.Providers, nil
	}
	if selection == "" || strings.Count(selection, ",") >= len(catalog.Providers) {
		return nil, ErrInvalid
	}
	available := make(map[string]Provider, len(catalog.Providers))
	for _, p := range catalog.Providers {
		available[p.Source().ID] = p
	}
	var selected []Provider
	for id := range strings.SplitSeq(selection, ",") {
		p, ok := available[id]
		if !ok || id == "" || id == "all" {
			return nil, ErrInvalid
		}
		selected = append(selected, p)
		delete(available, id) // IDs must be unique.
	}
	return selected, nil
}

func (catalog Catalog) Search(ctx context.Context, q Query) (Result, error) {
	out := Result{Sources: []SourceResult{}, Items: []Item{}, Warnings: []string{}, Page: q.Page}
	if !q.Valid() {
		return out, ErrInvalid
	}
	selected, err := catalog.selectProviders(q.Source)
	if err != nil {
		return out, err
	}

	type preview struct {
		candidate Candidate
		err       error
	}
	type feed struct {
		provider Provider
		index    int
		entries  []preview
		more     bool
		err      error
	}
	var feeds []feed
	compatible := false
	for i, p := range selected {
		s := p.Source()
		summary := SourceResult{ID: s.ID, Status: "unavailable"}
		if q.License != "all" && !slices.Contains(s.Licenses, q.License) {
			summary.Message = "This source does not offer the selected licence."
		} else {
			compatible = true
			if !s.Enabled {
				summary.Message = "This source is not enabled on this host."
			} else {
				summary.Status = "ok"
				feeds = append(feeds, feed{provider: p, index: i})
			}
		}
		out.Sources = append(out.Sources, summary)
	}
	if len(feeds) == 0 {
		if compatible {
			return out, ErrSource
		}
		return out, ErrInvalid
	}
	// Fixed per-source page lengths keep paging stable when a provider fails.
	size := 10
	if len(feeds) > 1 {
		size = 4
	}
	// A slow search must not use up the other providers' preview budget.
	// Start each feed's bounded thumbnails as soon as that feed returns.
	var searches sync.WaitGroup
	for i := range feeds {
		f := &feeds[i]
		searches.Go(func() {
			deadline, cancel := context.WithTimeout(ctx, 11*time.Second)
			query := q
			query.Source = out.Sources[f.index].ID
			if deadline.Err() != nil {
				f.err = deadline.Err()
				cancel()
				return
			}
			entries, more, err := f.provider.Search(deadline, query, size)
			cancel()
			f.more, f.err = more, err
			if err != nil {
				return
			}
			seen := make(map[string]bool)
			for _, c := range entries {
				if !q.Matches(c) || seen[c.Original] {
					continue
				}
				seen[c.Original] = true
				c.Source = query.Source
				c.Thumbnail, c.DataURL, c.OriginalData = "", "", nil
				f.entries = append(f.entries, preview{candidate: c})
				if len(f.entries) == size {
					break
				}
			}
			var previews sync.WaitGroup
			for j := range f.entries {
				p := &f.entries[j]
				previews.Go(func() {
					p.candidate.Thumbnail, p.err = catalog.Images.Preview(ctx, p.candidate)
				})
			}
			previews.Wait()
		})
	}
	searches.Wait()

	// Interleave in the user's source order, not network completion order.
	// Only a usable preview can suppress the same photo from a later feed.
	seen := make(map[string]bool)
	for range size {
		before := len(out.Items)
		for i := range feeds {
			f := &feeds[i]
			summary := &out.Sources[f.index]
			for len(f.entries) > 0 {
				entry := f.entries[0]
				f.entries = f.entries[1:]
				c := entry.candidate
				if seen[c.Original] {
					continue
				}
				if entry.err != nil || c.Thumbnail == "" {
					summary.Message = sourceMessage(entry.err, "Some previews were unavailable.")
					continue
				}
				seen[c.Original] = true
				c.ID = catalog.References.Remember(c)
				out.Items = append(out.Items, c.Item)
				summary.Count++
				break
			}
		}
		if len(out.Items) == before {
			break
		}
	}
	failures := 0
	for _, f := range feeds {
		summary := &out.Sources[f.index]
		if f.err != nil {
			failures++
			summary.Status = "error"
			summary.Message = sourceMessage(f.err, "Temporarily unavailable.")
		} else if f.more && q.Page < 20 {
			out.More = true
		}
		if summary.Message != "" && summary.Count == 0 {
			summary.Status = "error"
			out.Warnings = append(out.Warnings, f.provider.Source().Name+" · "+summary.Message)
		}
	}
	if failures == len(feeds) {
		if len(feeds) == 1 && errors.Is(feeds[0].err, ErrLimited) {
			return out, ErrLimited
		}
		return out, ErrOffline
	}
	return out, nil
}

// Never forward transport errors, upstream HTML or URLs with credentials.
func sourceMessage(err error, fallback string) string {
	switch {
	case errors.Is(err, ErrLimited):
		return "Request limit reached. Try again later."
	case errors.Is(err, ErrDenied):
		return "The provider declined this request."
	case errors.Is(err, ErrBusy):
		return "The provider is busy. Try again later."
	case errors.Is(err, context.DeadlineExceeded):
		return "Timed out. Try again on a stronger connection."
	default:
		return fallback
	}
}

func (catalog Catalog) Import(ctx context.Context, id string) (Item, error) {
	c, ok := catalog.References.Lookup(id)
	if !ok {
		return Item{}, ErrExpired
	}
	data, err := catalog.Images.Import(ctx, c)
	if err != nil {
		return Item{}, ErrImage
	}
	c.DataURL, c.Width, c.Height = data.JPEG, data.Width, data.Height
	c.OriginalData = data.Original
	return c.Item, nil
}
