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

type Result struct {
	Items    []Item   `json:"items"`
	Page     int      `json:"page"`
	More     bool     `json:"more"`
	Warnings []string `json:"warnings"`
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

func (catalog Catalog) Search(ctx context.Context, q Query) (Result, error) {
	out := Result{Items: []Item{}, Warnings: []string{}, Page: q.Page}
	if !q.Valid() {
		return out, ErrInvalid
	}
	var sources []Provider
	compatible := false
	for _, p := range catalog.Providers {
		s := p.Source()
		if q.Source != "all" && s.ID != q.Source {
			continue
		}
		if q.License != "all" && !slices.Contains(s.Licenses, q.License) {
			continue
		}
		compatible = true
		if !s.Enabled {
			if q.Source == s.ID {
				return out, ErrSource
			}
			continue
		}
		sources = append(sources, p)
	}
	if len(sources) == 0 {
		if compatible {
			return out, ErrSource
		}
		return out, ErrInvalid
	}
	// Fixed per-source page lengths keep paging stable when a provider fails.
	size := 10
	if len(sources) > 1 {
		size = 4
	}
	type feed struct {
		entries []Candidate
		more    bool
		err     error
	}
	feeds := make([]feed, len(sources))
	var searches sync.WaitGroup
	for i, p := range sources {
		searches.Go(func() {
			deadline, cancel := context.WithTimeout(ctx, 7*time.Second)
			defer cancel()
			items, more, err := p.Search(deadline, q, size)
			feeds[i] = feed{items, more, err}
		})
	}
	searches.Wait()
	if ctx.Err() != nil {
		return out, ErrOffline
	}
	var failures int
	for i, f := range feeds {
		if f.err != nil {
			failures++
			msg := " is temporarily unavailable."
			if errors.Is(f.err, ErrLimited) {
				msg = " has reached its request limit. Try again later."
			}
			out.Warnings = append(out.Warnings, sources[i].Source().Name+msg)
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
	// Interleave providers so the first row is useful even with mixed results.
	var pending []Candidate
	seen := make(map[string]bool)
	for j := 0; j < size; j++ {
		for i, f := range feeds {
			if f.err != nil || j >= len(f.entries) {
				continue
			}
			c := f.entries[j]
			if !q.Matches(c) || seen[c.Original] {
				continue
			}
			seen[c.Original] = true
			c.Source = sources[i].Source().ID
			pending = append(pending, c)
		}
	}
	// Fetch only this page, never prefetch originals or future result pages.
	var previews sync.WaitGroup
	for i, c := range pending {
		previews.Go(func() {
			if thumb, err := catalog.Images.Preview(ctx, c); err == nil {
				pending[i].Thumbnail = thumb
			}
		})
	}
	previews.Wait()
	for _, c := range pending {
		if c.Thumbnail == "" {
			continue
		}
		c.ID = catalog.References.Remember(c)
		out.Items = append(out.Items, c.Item)
	}
	if len(out.Items) < len(pending) {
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
