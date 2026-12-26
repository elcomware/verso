package media

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/elcomware/social-studio/internal/media/core"
	_ "modernc.org/sqlite"
)

const pixabayURL = "https://pixabay.com/"

// A single cache per key is shared across workspace mounts. It contains no
// project data, original bytes, import tickets, API keys or raw search strings.
type pixabay struct {
	client   *http.Client
	key, dsn string
	now      func() time.Time
}

func newPixabay(client *http.Client, key string) *pixabay {
	p := &pixabay{client: client, key: key, now: time.Now}
	if key == "" {
		return p
	}
	root, err := os.UserCacheDir()
	if err != nil {
		return p
	}
	dir := filepath.Join(root, "social-studio", "pixabay")
	if os.MkdirAll(dir, 0700) != nil {
		return p
	}
	file := filepath.Join(dir, fmt.Sprintf("%x.db", sha256.Sum256([]byte(key))))
	path := filepath.ToSlash(file)
	if !strings.HasPrefix(path, "/") {
		path = "/" + path // Windows drive
	}
	u := url.URL{Scheme: "file", Path: path, RawQuery: "_pragma=busy_timeout(4000)&_txlock=immediate"}
	p.dsn = u.String()
	return p
}

func (p *pixabay) Source() core.Source {
	return core.Source{ID: "pixabay", Name: "Pixabay", Website: pixabayURL, Licenses: []string{"stock"}, Enabled: p.key != "" && p.dsn != ""}
}

func pixabayImage(raw string) bool {
	if !trusted(raw, "cdn.pixabay.com", "pixabay.com") {
		return false
	}
	u, _ := url.Parse(raw)
	if strings.Contains(u.Path, "..") || strings.Contains(u.Path, "\\") || u.RawQuery != "" {
		return false
	}
	return (u.Host == "cdn.pixabay.com" && strings.HasPrefix(u.Path, "/photo/")) ||
		(u.Host == "pixabay.com" && strings.HasPrefix(u.Path, "/get/"))
}

// Select only the documented image fields. Never cache profile details,
// unrelated response fields or a user-supplied URL.
type pixabayPage struct {
	TotalHits int
	Hits      []struct {
		Type, Tags, User, PageURL, PreviewURL, LargeImageURL string
		ImageWidth, ImageHeight                              int
	}
}

func (p *pixabay) Search(ctx context.Context, q core.Query, size int) ([]core.Candidate, bool, error) {
	if !p.Source().Enabled {
		return nil, false, core.ErrSource
	}
	args := url.Values{"q": {q.Text}, "image_type": {"photo"}, "safesearch": {"true"},
		"page": {strconv.Itoa(q.Page)}, "per_page": {strconv.Itoa(size)}}
	if aspect := map[string]string{"landscape": "horizontal", "portrait": "vertical"}[q.Orientation]; aspect != "" {
		args.Set("orientation", aspect)
	}
	page, err := p.searchPage(ctx, args)
	if err != nil {
		return nil, false, err
	}
	var items []core.Candidate
	for _, h := range page.Hits {
		if h.Type != "photo" || !trusted(h.PageURL, "pixabay.com") || !pixabayImage(h.PreviewURL) || !pixabayImage(h.LargeImageURL) {
			continue
		}
		c := core.Candidate{Item: core.Item{
			Title: title(h.Tags), Author: clean(h.User, 180), SourceURL: h.PageURL,
			Width: h.ImageWidth, Height: h.ImageHeight,
			License: "Pixabay Content License", LicenseURL: pixabayURL + "service/terms/",
		}, Class: "stock", Preview: h.PreviewURL, Original: h.LargeImageURL}
		c.Attribution = "Photo by " + c.Author + " via Pixabay · " + c.SourceURL + " · " + c.LicenseURL
		items = append(items, c)
	}
	return items, page.TotalHits > size*q.Page, nil
}

func (p *pixabay) fetch(ctx context.Context, args url.Values) (pixabayPage, time.Duration, error) {
	var page pixabayPage
	args.Set("key", p.key)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, pixabayURL+"api/?"+args.Encode(), nil)
	if err != nil {
		return page, 0, unavailable
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", "application/json")
	res, err := p.client.Do(req)
	if err != nil {
		return page, 0, unavailable // A URL error can contain the key.
	}
	defer res.Body.Close()
	var wait time.Duration
	if res.StatusCode == http.StatusTooManyRequests || res.Header.Get("X-RateLimit-Remaining") == "0" {
		seconds, e := strconv.ParseInt(res.Header.Get("X-RateLimit-Reset"), 10, 32)
		if e != nil || seconds < 1 {
			seconds = 60
		}
		wait = time.Duration(seconds) * time.Second
	}
	body, err := readResponse(res, 2<<20)
	if err != nil {
		return page, wait, err
	}
	if json.Unmarshal(body, &page) != nil || page.Hits == nil || len(page.Hits) > 10 || page.TotalHits < 0 {
		return page, wait, unavailable
	}
	return page, wait, nil
}

// The immediate transaction serialises cache misses and quota checks even if
// two workspaces or host processes search concurrently. It only surrounds
// one bounded API request. Thumbnails and imports run outside the transaction.
func (p *pixabay) searchPage(ctx context.Context, args url.Values) (pixabayPage, error) {
	var page pixabayPage
	db, err := sql.Open("sqlite", p.dsn)
	if err != nil {
		return page, unavailable
	}
	defer db.Close()
	tx, err := db.Begin()
	if err != nil {
		return page, unavailable
	}
	defer tx.Rollback()
	now := p.now()
	if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS pages (id BLOB PRIMARY KEY, expires INTEGER, data BLOB);
		CREATE TABLE IF NOT EXISTS calls (expires INTEGER, retry INTEGER);`); err != nil {
		return page, unavailable
	}
	if _, err = tx.Exec("DELETE FROM pages WHERE expires<=?", now.UnixMilli()); err != nil {
		return page, unavailable
	}
	id := sha256.Sum256([]byte(args.Encode()))
	var data []byte
	err = tx.QueryRow("SELECT data FROM pages WHERE id=?", id[:]).Scan(&data)
	if err == nil {
		if json.Unmarshal(data, &page) != nil || tx.Commit() != nil {
			return page, unavailable
		}
		return page, nil
	}
	if err != sql.ErrNoRows || ctx.Err() != nil {
		return page, unavailable
	}
	if _, err = tx.Exec("DELETE FROM calls WHERE expires<=? AND retry<=?", now.UnixMilli(), now.UnixMilli()); err != nil {
		return page, unavailable
	}
	var pages, calls int
	var retry int64
	if tx.QueryRow("SELECT (SELECT count(*) FROM pages), count(*), coalesce(max(retry),0) FROM calls").Scan(&pages, &calls, &retry) != nil {
		return page, unavailable
	}
	// Preserve every unexpired response for 24 hours. At capacity, decline
	// new searches instead of evicting a result before the required period.
	if pages >= 1024 || calls >= 100 || now.UnixMilli() < retry {
		return page, core.ErrLimited
	}
	page, wait, fetchErr := p.fetch(ctx, args)
	now = p.now()
	if _, err = tx.Exec("INSERT INTO calls VALUES (?,?)", now.Add(time.Minute).UnixMilli(), now.Add(wait).UnixMilli()); err != nil {
		return page, unavailable
	}
	if fetchErr == nil {
		data, err = json.Marshal(page)
		if err != nil || len(data) > 64<<10 || strings.Contains(string(data), p.key) {
			fetchErr = unavailable
		} else if _, err = tx.Exec("INSERT INTO pages VALUES (?,?,?)", id[:], now.Add(24*time.Hour).UnixMilli(), data); err != nil {
			return page, unavailable
		}
	}
	if tx.Commit() != nil {
		return page, unavailable
	}
	return page, fetchErr
}
