// Package core coordinates interactive image search. The ports have no HTTP,
// database or UI dependencies. Source URLs for importing bytes stay private.
package core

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
	ID          string `json:"id"`
	Title       string `json:"title"`
	Author      string `json:"author"`
	Source      string `json:"source"`
	SourceURL   string `json:"sourceUrl"`
	License     string `json:"license"`
	LicenseURL  string `json:"licenseUrl"`
	Attribution string `json:"attribution"`
	Width       int    `json:"width"`
	Height      int    `json:"height"`
	Thumbnail   string `json:"thumbnail"`
	DataURL     string `json:"dataUrl,omitempty"`
}

type Candidate struct {
	Item
	Class, Preview, Original string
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

type Images interface {
	Preview(context.Context, Candidate) (string, error)
	Import(context.Context, Candidate) (string, int, int, error)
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

	type feed struct {
		provider Provider
		index    int
		entries  []Candidate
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
	var searches sync.WaitGroup
	for i := range feeds {
		f := &feeds[i]
		searches.Go(func() {
			deadline, cancel := context.WithTimeout(ctx, 7*time.Second)
			defer cancel()
			query := q
			query.Source = out.Sources[f.index].ID
			if deadline.Err() != nil {
				f.err = deadline.Err()
				return
			}
			f.entries, f.more, f.err = f.provider.Search(deadline, query, size)
		})
	}
	searches.Wait()
	var failures int
	for i, f := range feeds {
		if f.err != nil || ctx.Err() != nil {
			failures++
			summary := &out.Sources[f.index]
			summary.Status = "error"
			summary.Message = "Temporarily unavailable."
			if errors.Is(f.err, ErrLimited) {
				summary.Message = "Request limit reached. Try again later."
			}
			// Transport errors can include keys and URLs. Expose only fixed text.
			out.Warnings = append(out.Warnings, f.provider.Source().Name+" · "+summary.Message)
			feeds[i].entries = nil
		} else if f.more && q.Page < 20 {
			out.More = true
		}
	}
	if failures == len(feeds) {
		if len(feeds) == 1 && errors.Is(feeds[0].err, ErrLimited) {
			return out, ErrLimited
		}
		return out, ErrOffline
	}

	// Take one eligible candidate per source per round, skipping duplicates
	// and licence or shape mismatches before moving on to the next provider.
	type preview struct {
		candidate Candidate
		index     int
	}
	var pending []preview
	seen := make(map[string]bool)
	for range size {
		before := len(pending)
		for i := range feeds {
			f := &feeds[i]
			for len(f.entries) > 0 {
				c := f.entries[0]
				f.entries = f.entries[1:]
				if !q.Matches(c) || seen[c.Original] {
					continue
				}
				seen[c.Original] = true
				c.Source = out.Sources[f.index].ID
				c.Thumbnail, c.DataURL = "", ""
				pending = append(pending, preview{c, f.index})
				break
			}
		}
		if len(pending) == before {
			break
		}
	}
	// Fetch only this page, never prefetch originals or future result pages.
	var previews sync.WaitGroup
	for i := range pending {
		previews.Go(func() {
			c := &pending[i].candidate
			if thumb, err := catalog.Images.Preview(ctx, *c); err == nil {
				c.Thumbnail = thumb
			}
		})
	}
	previews.Wait()
	for _, p := range pending {
		c := p.candidate
		summary := &out.Sources[p.index]
		if c.Thumbnail == "" {
			summary.Message = "Some previews were unavailable."
			continue
		}
		c.ID = catalog.References.Remember(c)
		out.Items = append(out.Items, c.Item)
		summary.Count++
	}
	if len(out.Items) < len(pending) {
		for i, s := range out.Sources {
			if s.Status == "ok" && s.Count == 0 && s.Message != "" {
				out.Sources[i].Status = "error"
				out.Sources[i].Message = "Previews could not be loaded."
			}
		}
		out.Warnings = append(out.Warnings, "Some previews were unavailable. Try another page or source.")
	}
	return out, nil
}

func (catalog Catalog) Import(ctx context.Context, id string) (Item, error) {
	c, ok := catalog.References.Lookup(id)
	if !ok {
		return Item{}, ErrExpired
	}
	data, w, h, err := catalog.Images.Import(ctx, c)
	if err != nil {
		return Item{}, ErrImage
	}
	c.DataURL, c.Width, c.Height = data, w, h
	return c.Item, nil
}
