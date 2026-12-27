package media

import (
	"context"
	"encoding/json"
	"errors"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"unicode"

	"github.com/elcomware/social-studio/internal/media/core"
)

const userAgent = "SocialStudio/1.0 (https://elcomware.com; contact@elcomware.com)"
const cc = "https://creativecommons.org/"
const openverseURL = "https://api.openverse.org/v1/images/"
const commonsURL = "https://commons.wikimedia.org/"
const articURL = "https://www.artic.edu/"
const pexelsURL = "https://www.pexels.com/"

var unavailable = errors.New("source unavailable")

type credentials struct{ openverse, pexels, pixabay string }
type provider struct {
	info   core.Source
	client *http.Client
	key    string
	query  func(context.Context, provider, core.Query, int) ([]core.Candidate, bool, error)
}

func providers(client *http.Client, keys credentials) []core.Provider {
	return []core.Provider{
		provider{core.Source{ID: "openverse", Licenses: []string{"public", "by"}, Name: "Openverse", Enabled: true, Website: "https://openverse.org/"}, client, keys.openverse, openverse},
		provider{core.Source{ID: "wikimedia", Licenses: []string{"public", "by"}, Name: "Wikimedia Commons", Enabled: true, Website: commonsURL}, client, "", wikimedia},
		provider{core.Source{ID: "artic", Licenses: []string{"public"}, Name: "Art Institute of Chicago", Enabled: true, Website: articURL}, client, "", artic},
		provider{core.Source{ID: "pexels", Licenses: []string{"stock"}, Name: "Pexels", Enabled: keys.pexels != "", Website: pexelsURL}, client, keys.pexels, pexels},
		newPixabay(client, keys.pixabay),
	}
}
func (p provider) Source() core.Source { return p.info }
func (p provider) Search(ctx context.Context, q core.Query, size int) ([]core.Candidate, bool, error) {
	return p.query(ctx, p, q, size)
}

func get(ctx context.Context, client *http.Client, endpoint, accept, key string, maxBytes int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, unavailable
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", accept)
	if req.URL.Host == "api.artic.edu" || req.URL.Host == "www.artic.edu" {
		req.Header.Set("AIC-User-Agent", userAgent)
	}
	if key != "" {
		req.Header.Set("Authorization", key)
	}
	res, err := client.Do(req)
	if errors.Is(err, context.DeadlineExceeded) {
		return nil, context.DeadlineExceeded
	}
	if err != nil {
		return nil, unavailable
	}
	defer res.Body.Close()
	return readResponse(res, maxBytes)
}

func readResponse(res *http.Response, maxBytes int64) ([]byte, error) {
	switch res.StatusCode {
	case http.StatusUnauthorized, http.StatusForbidden:
		return nil, core.ErrDenied
	case http.StatusTooManyRequests:
		return nil, core.ErrLimited
	case http.StatusServiceUnavailable:
		return nil, core.ErrBusy
	}
	if res.StatusCode != http.StatusOK || res.ContentLength > maxBytes {
		return nil, unavailable
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxBytes+1))
	if err != nil || int64(len(raw)) > maxBytes {
		return nil, unavailable
	}
	return raw, nil
}

func (p provider) request(ctx context.Context, base string, args url.Values, out any) error {
	key := p.key
	if key != "" && p.info.ID == "openverse" {
		key = "Bearer " + key
	}
	data, err := get(ctx, p.client, base+"?"+args.Encode(), "application/json", key, 2<<20)
	if err != nil {
		return err
	}
	if json.Unmarshal(data, out) != nil {
		return unavailable
	}
	return nil
}

func trusted(raw string, hosts ...string) bool {
	if len(raw) == 0 || len(raw) > 2048 {
		return false
	}
	u, err := url.Parse(raw)
	return err == nil && u.Scheme == "https" && u.User == nil && u.Fragment == "" && u.Path != "" && slices.Contains(hosts, u.Host)
}

var tags = regexp.MustCompile("<[^>]*>")

func clean(s string, max int) string {
	s = strings.Join(strings.Fields(html.UnescapeString(tags.ReplaceAllString(s, " "))), " ")
	if r := []rune(s); len(r) > max {
		return string(r[:max])
	}
	return s
}
func title(s string) string {
	s = clean(s, 80)
	if s == "" {
		return "Untitled"
	}
	return s
}
func credit(i *core.Candidate) {
	i.Attribution = i.Title
	if i.Author != "" {
		i.Attribution += " — " + i.Author
	}
	i.Attribution += ". " + i.SourceURL + " · " + i.License + " " + i.LicenseURL
}

// Only import licenses that permit both commercial re-use and adaptation.
// BY-SA is intentionally not treated as BY. Separate share-alike terms need
// an explicit downstream publishing flow.
func licensed(c *core.Candidate, code, version string) bool {
	switch code {
	case "pdm":
		c.Class, c.License, c.LicenseURL = "public", "Public domain", cc+"publicdomain/mark/1.0/"
	case "cc0":
		c.Class, c.License, c.LicenseURL = "public", "CC0 1.0", cc+"publicdomain/zero/1.0/"
	case "by":
		if !slices.Contains([]string{"1.0", "2.0", "2.5", "3.0", "4.0"}, version) {
			return false
		}
		c.Class, c.License, c.LicenseURL = "by", "CC BY "+version, cc+"licenses/by/"+version+"/"
	default:
		return false
	}
	credit(c)
	return true
}

var uuid = regexp.MustCompile("^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$")

// Openverse indexes several catalogues. Pair each landing page with its
// own approved image host and keep the Openverse thumbnail endpoint.
func openverseOrigin(original, page string) bool {
	switch {
	case trusted(original, "live.staticflickr.com"):
		return trusted(page, "www.flickr.com", "flickr.com")
	case trusted(original, "upload.wikimedia.org"):
		return trusted(page, "commons.wikimedia.org")
	case trusted(original, "cdn.stocksnap.io"):
		return trusted(page, "stocksnap.io") && strings.HasPrefix(page, "https://stocksnap.io/photo/")
	case trusted(original, "pd.w.org"):
		return trusted(page, "wordpress.org") && strings.HasPrefix(page, "https://wordpress.org/photos/photo/")
	default:
		return false
	}
}

// The indexer's thumbnail can fail even when the source image is online.
// Derive only documented, reduced versions of the same licensed image.
// Reject arbitrary image URLs, queries and Flickr original-size secrets.
var flickrImage = regexp.MustCompile(`^(https://live\.staticflickr\.com/[0-9]+/[0-9]+_[a-f0-9]+)(?:_[bchzk])?\.jpg$`)
var commonsImage = regexp.MustCompile(`^https://upload\.wikimedia\.org/wikipedia/commons/([a-f0-9]/[a-f0-9]{2})/([^/?#]+\.(?:[jJ][pP][eE]?[gG]|[pP][nN][gG]))$`)

func openversePreview(original string) string {
	if m := flickrImage.FindStringSubmatch(original); m != nil {
		return m[1] + "_n.jpg"
	}
	if m := commonsImage.FindStringSubmatch(original); m != nil {
		name, err := url.PathUnescape(m[2])
		if err == nil && !strings.ContainsAny(name, "/\\") {
			return "https://upload.wikimedia.org/wikipedia/commons/thumb/" + m[1] + "/" + m[2] + "/330px-" + m[2]
		}
	}
	return ""
}

func openverse(ctx context.Context, p provider, q core.Query, size int) ([]core.Candidate, bool, error) {
	args := url.Values{"q": {q.Text}, "page": {strconv.Itoa(q.Page)}, "page_size": {strconv.Itoa(size)}, "license": {map[string]string{"all": "cc0,pdm,by", "public": "cc0,pdm", "by": "by"}[q.License]}, "mature": {"false"}, "source": {"flickr,wikimedia,wordpress,stocksnap"}}
	if aspect := map[string]string{"landscape": "wide", "portrait": "tall", "square": "square"}[q.Orientation]; aspect != "" {
		args.Set("aspect_ratio", aspect)
	}
	var resp struct {
		Count   int `json:"page_count"`
		Results []struct {
			ID, Title, Creator, URL, License string
			Width, Height                    int
			Mature                           bool
			Page                             string `json:"foreign_landing_url"`
			LicenseVersion                   string `json:"license_version"`
			LicenseURL                       string `json:"license_url"`
		}
	}
	if err := p.request(ctx, openverseURL, args, &resp); err != nil {
		return nil, false, err
	}
	if resp.Results == nil {
		return nil, false, unavailable
	}
	var entries []core.Candidate
	for _, v := range resp.Results {
		if v.Mature || !uuid.MatchString(v.ID) || !openverseOrigin(v.URL, v.Page) {
			continue
		}
		c := core.Candidate{
			Item:    core.Item{Title: title(v.Title), Author: clean(v.Creator, 200), Width: v.Width, Height: v.Height, SourceURL: v.Page},
			Preview: openverseURL + v.ID + "/thumb/", Original: v.URL, PreviewFallback: openversePreview(v.URL),
		}
		if !licensed(&c, v.License, v.LicenseVersion) {
			continue
		}
		if v.License == "by" && normalLicense(v.LicenseURL) != c.LicenseURL {
			continue
		}
		entries = append(entries, c)
	}
	return entries, q.Page < resp.Count, nil
}
func normalLicense(s string) string {
	return strings.TrimSuffix(strings.Replace(s, "http://creativecommons.org/", cc, 1), "/") + "/"
}

func wikimedia(ctx context.Context, p provider, q core.Query, size int) ([]core.Candidate, bool, error) {
	return searchCommons(ctx, p, q, size, "bitmap")
}
func searchCommons(ctx context.Context, p provider, q core.Query, size int, kind string) ([]core.Candidate, bool, error) {
	args := url.Values{
		"action": {"query"}, "format": {"json"}, "formatversion": {"2"}, "generator": {"search"}, "gsrsearch": {q.Text + " filetype:" + kind}, "gsrnamespace": {"6"}, "gsrlimit": {strconv.Itoa(size)}, "gsroffset": {strconv.Itoa((q.Page - 1) * size)},
		"prop": {"imageinfo"}, "iiprop": {"url|size|mime|extmetadata"}, "iiurlwidth": {"330"}, "iiextmetadatafilter": {"Artist|Attribution|Restrictions|LicenseShortName|LicenseUrl"}, "iiextmetadatalanguage": {"en"},
	}
	type commonsPage struct {
		Continue json.RawMessage
		Error    *struct{ Code string }
		Query    struct {
			Pages []struct {
				Title         string
				Index, PageID int
				ImageInfo     []struct {
					URL, ThumbURL, Mime string
					Width, Height       int
					Size                int64
					ExtMetadata         map[string]struct{ Value string }
				}
			}
		}
	}
	var resp commonsPage
	if err := p.request(ctx, commonsURL+"w/api.php", args, &resp); err != nil {
		return nil, false, err
	}
	// Commons returns HTTP 200 even for a Cirrus overload. On the first
	// page we can still search its filename index with the exact phrase.
	// Never switch providers or retry a refused or rate-limited request.
	prefix := resp.Error != nil && resp.Error.Code == "cirrussearch-too-busy-error"
	if prefix && q.Page == 1 && ctx.Err() == nil {
		name := []rune(strings.TrimSpace(q.Text))
		if len(name) == 0 {
			return nil, false, core.ErrInvalid
		}
		name[0] = unicode.ToUpper(name[0])
		args.Set("generator", "allimages")
		for _, key := range []string{"gsrsearch", "gsrnamespace", "gsrlimit", "gsroffset"} {
			args.Del(key)
		}
		args.Set("gaiprefix", string(name))
		args.Set("gailimit", strconv.Itoa(size))
		resp = commonsPage{}
		if err := p.request(ctx, commonsURL+"w/api.php", args, &resp); err != nil {
			return nil, false, err
		}
	}
	if resp.Error != nil {
		switch resp.Error.Code {
		case "ratelimited":
			return nil, false, core.ErrLimited
		case "cirrussearch-too-busy-error", "maxlag":
			return nil, false, core.ErrBusy
		default:
			return nil, false, unavailable
		}
	}
	var entries []core.Candidate
	pages := resp.Query.Pages
	sort.SliceStable(pages, func(i, j int) bool { return pages[i].Index < pages[j].Index })
	for _, page := range pages {
		if len(page.ImageInfo) == 0 || page.PageID <= 0 {
			continue
		}
		v := page.ImageInfo[0]
		if !trusted(v.URL, "upload.wikimedia.org") {
			continue
		}
		if kind == "bitmap" {
			if v.Mime != "image/jpeg" && v.Mime != "image/png" || !trusted(v.ThumbURL, "upload.wikimedia.org", "thumb.wikimedia.org") {
				continue
			}
		} else if v.Size <= 0 || v.Size > 16<<20 || !allowedRecording(kind, v.Mime) {
			continue
		}
		meta := v.ExtMetadata
		if meta["Restrictions"].Value != "" {
			continue
		}
		author := clean(meta["Attribution"].Value, 200)
		if author == "" {
			author = clean(meta["Artist"].Value, 200)
		}
		c := core.Candidate{
			Item:    core.Item{Title: title(strings.TrimPrefix(page.Title, "File:")), Author: author, Width: v.Width, Height: v.Height, SourceURL: commonsURL + "?curid=" + strconv.Itoa(page.PageID)},
			Preview: v.ThumbURL, Original: v.URL,
		}
		// Use Commons' own resized image for large originals.
		if kind == "bitmap" && v.Width > 1920 && strings.Contains(c.Preview, "/thumb/") {
			a, b, ok := strings.Cut(c.Preview, "/330px-")
			if ok {
				c.Original = a + "/1920px-" + b
			}
		}
		code := clean(meta["LicenseShortName"].Value, 50)
		switch code {
		case "Public domain":
			licensed(&c, "pdm", "")
		case "CC0", "CC0 1.0":
			licensed(&c, "cc0", "")
		default:
			version, ok := strings.CutPrefix(code, "CC BY ")
			if !ok || !licensed(&c, "by", version) || normalLicense(meta["LicenseUrl"].Value) != c.LicenseURL {
				continue
			}
		}
		entries = append(entries, c)
	}
	// Filename pagination needs a continuation token, not the search offset.
	if prefix && len(entries) == 0 {
		return nil, false, core.ErrBusy
	}
	return entries, !prefix && len(resp.Continue) > 0, nil
}

func artic(ctx context.Context, p provider, q core.Query, size int) ([]core.Candidate, bool, error) {
	args := url.Values{"q": {q.Text}, "page": {strconv.Itoa(q.Page)}, "limit": {strconv.Itoa(size)}, "query[term][is_public_domain]": {"true"}, "fields": {"id,title,artist_title,is_public_domain,image_id,thumbnail"}}
	var resp struct {
		Pagination struct {
			TotalPages int `json:"total_pages"`
		}
		Data []struct {
			ID        int
			Title     string
			Artist    string `json:"artist_title"`
			Image     string `json:"image_id"`
			Public    bool   `json:"is_public_domain"`
			Thumbnail struct{ Width, Height int }
		}
	}
	if err := p.request(ctx, "https://api.artic.edu/api/v1/artworks/search", args, &resp); err != nil {
		return nil, false, err
	}
	if resp.Data == nil {
		return nil, false, unavailable
	}
	var entries []core.Candidate
	for _, v := range resp.Data {
		if !v.Public || v.ID <= 0 || !uuid.MatchString(v.Image) {
			continue
		}
		img := articURL + "iiif/2/" + v.Image + "/full/"
		c := core.Candidate{
			Item:    core.Item{Title: title(v.Title), Author: clean(v.Artist, 180), Width: v.Thumbnail.Width, Height: v.Thumbnail.Height, SourceURL: articURL + "artworks/" + strconv.Itoa(v.ID)},
			Preview: img + "400,/0/default.jpg", Original: img + "1686,/0/default.jpg",
			// The museum recommends 843 as its widely cached IIIF size.
			PreviewFallback: img + "843,/0/default.jpg", ImportFallback: img + "843,/0/default.jpg",
		}
		licensed(&c, "pdm", "")
		c.Attribution += " · Art Institute of Chicago"
		entries = append(entries, c)
	}
	return entries, q.Page < resp.Pagination.TotalPages, nil
}

func pexels(ctx context.Context, p provider, q core.Query, size int) ([]core.Candidate, bool, error) {
	args := url.Values{"query": {q.Text}, "page": {strconv.Itoa(q.Page)}, "per_page": {strconv.Itoa(size)}}
	if q.Orientation != "any" {
		args.Set("orientation", q.Orientation)
	}
	var resp struct {
		Total  int `json:"total_results"`
		Photos []struct {
			Alt, Photographer, URL string
			Width, Height          int
			Src                    struct{ Medium, Large2X string }
		}
	}
	if err := p.request(ctx, "https://api.pexels.com/v1/search", args, &resp); err != nil {
		return nil, false, err
	}
	if resp.Photos == nil {
		return nil, false, unavailable
	}
	var entries []core.Candidate
	for _, v := range resp.Photos {
		if !trusted(v.URL, "www.pexels.com") || !trusted(v.Src.Medium, "images.pexels.com") || !trusted(v.Src.Large2X, "images.pexels.com") {
			continue
		}
		c := core.Candidate{
			Item:    core.Item{Title: title(v.Alt), Author: clean(v.Photographer, 180), Width: v.Width, Height: v.Height, SourceURL: v.URL, License: "Pexels License", LicenseURL: pexelsURL + "license/"},
			Preview: v.Src.Medium, Original: v.Src.Large2X, Class: "stock",
		}
		c.Attribution = "Photo by " + c.Author + " on Pexels · " + c.SourceURL + " · " + c.LicenseURL
		entries = append(entries, c)
	}
	return entries, resp.Total > size*q.Page, nil
}
