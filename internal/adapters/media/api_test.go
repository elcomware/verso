package media

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/adapters/native"
	core "github.com/elcomware/verso/internal/domain/media"
)

type fake func(*http.Request) *http.Response

func (f fake) RoundTrip(r *http.Request) (*http.Response, error) { return f(r), nil }
func response(code int, body string) *http.Response {
	return &http.Response{StatusCode: code, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(body))}
}
func call(t *testing.T, mux *http.ServeMux, path, body string, code int) string {
	t.Helper()
	method := "GET"
	if body != "" {
		method = "POST"
	}
	r, err := native.Dispatch(context.Background(), mux, method, "/api/media/"+path, body, map[string]string{"Content-Type": "application/json"})
	if err != nil || r.Status != code || r.Headers["Cache-Control"] != "no-store" {
		t.Fatalf("reply %d (%v) %.240s", r.Status, err, r.Body)
	}
	return r.Body
}

const ovData = `{"page_count":2,"results":[{"id":"01234567-1111-2222-3333-012345678901","title":"Lake","creator":"Lee","url":"https://live.staticflickr.com/full.jpg","foreign_landing_url":"https://www.flickr.com/works/01","width":500,"height":250,"license":"by","license_version":"4.0","license_url":"https://creativecommons.org/licenses/by/4.0/"}]}`
const wikiData = `{"query":{"pages":[{"index":1,"pageid":12,"title":"File:Flower.jpg","imageinfo":[{"url":"https://upload.wikimedia.org/full.jpg","thumburl":"https://thumb.wikimedia.org/thumb/photo/330px-photo.jpg","mime":"image/jpeg","width":6000,"height":3000,"extmetadata":{"LicenseShortName":{"value":"CC0"},"Artist":{"value":"<a>Sam &amp; Lee</a>"}}}]}]}}`
const museumData = `{"data":[{"id":12,"title":"Sunset","artist_title":"Anna","is_public_domain":true,"image_id":"01234567-1111-2222-3333-012345678901","thumbnail":{"width":80,"height":160}}]}`
const stockData = `{"total_results":1,"photos":[{"width":900,"height":900,"url":"https://www.pexels.com/photo/item","photographer":"Abi","alt":"Nature","src":{"medium":"https://images.pexels.com/s.jpg","large2x":"https://images.pexels.com/import.jpg"}}]}`

func TestNativeMediaSearchAndImport(t *testing.T) {
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 2000, 200))); err != nil {
		t.Fatal(err)
	}
	client := fake(func(r *http.Request) *http.Response {
		if r.Method != "GET" || r.URL.Scheme != "https" || r.Header.Get("User-Agent") != userAgent {
			t.Error("invalid provider request")
		}
		if r.Header.Get("Accept") != "application/json" {
			if r.Header.Get("Authorization") != "" {
				t.Error("API key reached CDN")
			}
			return response(200, buf.String())
		}
		if r.URL.Query().Get("q") != "Lomé & sky" && r.URL.Query().Get("query") != "Lomé & sky" && r.URL.Query().Get("gsrsearch") != "Lomé & sky filetype:bitmap" {
			t.Error("query encoding")
		}
		key := r.Header.Get("Authorization")
		switch r.URL.Host {
		case "api.openverse.org":
			if key != "Bearer testkey1" {
				t.Error("Openverse token")
			}
			return response(200, ovData)
		case "api.pexels.com":
			if key != "testkey2" {
				t.Error("Pexels key")
			}
			return response(200, stockData)
		case "commons.wikimedia.org":
			return response(200, wikiData)
		case "api.artic.edu":
			return response(200, museumData)
		}
		t.Error("unknown provider")
		return response(500, "")
	})
	mux := http.NewServeMux()
	mount(mux, credentials{openverse: "testkey1", pexels: "testkey2"}, client)
	if r := call(t, mux, "sources", "", 200); strings.Contains(r, "testkey") || !strings.Contains(r, "pexels") {
		t.Fatal("source metadata")
	}
	search := "search?q=Lom%C3%A9+%26+sky"
	raw := call(t, mux, search, "", 200)
	var result core.Result
	if json.Unmarshal([]byte(raw), &result) != nil || len(result.Items) != 4 || !result.More || len(result.Warnings) != 0 || strings.Contains(raw, "staticflickr") || strings.Contains(raw, "testkey") {
		t.Fatalf("bad response %.300s", raw)
	}
	if result.Items[1].Author != "Sam & Lee" {
		t.Error("attribution rendering")
	}
	for i, source := range []string{"openverse", "wikimedia", "artic", "pexels"} {
		item := result.Items[i]
		if item.Source != source || item.ID == "" || !strings.HasPrefix(item.Thumbnail, "data:image/jpeg;base64,") || item.DataURL != "" || !strings.Contains(item.Attribution, item.SourceURL) {
			t.Error(source)
		}
		body := `{"id":"` + item.ID + `"}`
		var imported core.Item
		if json.Unmarshal([]byte(call(t, mux, "import", body, 200)), &imported) != nil || imported.ID != item.ID || imported.Width != 1920 || imported.Height != 192 {
			t.Errorf("import %s", source)
		}
		if item.OriginalData != nil || !bytes.Equal(imported.OriginalData, buf.Bytes()) {
			t.Fatal("original missing, altered or leaked in preview")
		}
		b, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(imported.DataURL, "data:image/jpeg;base64,"))
		pic, e := jpeg.Decode(bytes.NewReader(b))
		if e != nil || err != nil || pic.Bounds().Dx() != 1920 {
			t.Fatal("bad JPEG")
		}
		if red, _, _, _ := pic.At(1, 1).RGBA(); red < 65000 {
			t.Error("alpha matte")
		}
		fresh := http.NewServeMux()
		mount(fresh, credentials{}, client)
		call(t, fresh, "import", body, 410)
	}
	for filter, source := range map[string]string{"orientation=portrait&license=public": "artic", "license=by": "openverse", "license=stock": "pexels", "license=public&orientation=landscape": "wikimedia"} {
		var filtered core.Result
		if json.Unmarshal([]byte(call(t, mux, search+"&"+filter, "", 200)), &filtered) != nil || len(filtered.Items) != 1 || filtered.Items[0].Source != source {
			t.Fatal(filter)
		}
	}
}
func TestBoundariesAndFailures(t *testing.T) {
	mux := http.NewServeMux()
	mount(mux, credentials{}, fake(func(r *http.Request) *http.Response {
		if r.URL.Host == "api.openverse.org" {
			return response(429, "")
		}
		if r.URL.Host == "commons.wikimedia.org" {
			return response(200, `{"error":{"code":"cirrussearch-too-busy-error"}} `)
		}
		if r.URL.Host == "api.artic.edu" {
			return response(200, `{"data":[]}`)
		}
		t.Errorf("unknown endpoint %s", r.URL)
		return response(500, "")
	}))
	for _, q := range []string{"", "q=a&source=missing", "q=a&page=0", "q=a&page=21", "q=a&orientation=circle", "q=a&license=nd"} {
		call(t, mux, "search?"+q, "", 400)
	}
	for _, body := range []string{`{"url":"https://example.com/pic.jpg"}`, `{"id":"a"}{}`, `{}`} {
		call(t, mux, "import", body, 400)
	}
	call(t, mux, "search?q=a&source=pexels", "", 503)
	call(t, mux, "search?q=a&license=stock", "", 503)
	call(t, mux, "search?q=a&source=openverse", "", 429)
	call(t, mux, "search?q=a&source=wikimedia", "", 503)
	response := call(t, mux, "search?q=a", "", 200)
	if !strings.Contains(response, "Openverse") || !strings.Contains(response, "Wikimedia Commons") {
		t.Fatal("missing partial failure warnings")
	}
	now := time.Now()
	refs := refs{now: func() time.Time { return now }, items: map[string]ticket{}}
	id := refs.Remember(core.Candidate{})
	now = now.Add(21 * time.Minute)
	if _, ok := refs.Lookup(id); ok {
		t.Fatal("expired reference")
	}
}
func TestLicenseAndPreviewChecks(t *testing.T) {
	for _, change := range [][2]string{{"by\",", "by-nc\","}, {"staticflickr.com", "example.org"}, {"by/4.0/", "by-sa/4.0/"}, {"Lee", ""}, {"\"title\"", "\"mature\":true,\"title\""}} {
		mux := http.NewServeMux()
		mount(mux, credentials{}, fake(func(r *http.Request) *http.Response {
			if r.URL.Path != "/v1/images/" {
				t.Error("ineligible preview fetched")
			}
			return response(200, strings.Replace(ovData, change[0], change[1], 1))
		}))
		raw := call(t, mux, "search?q=lake&source=openverse", "", 200)
		if !strings.Contains(raw, `"items":[]`) {
			t.Fatal("license or source filter")
		}
	}
	for _, test := range []string{"redirect", "invalid", "oversized"} {
		mux := http.NewServeMux()
		mount(mux, credentials{}, fake(func(r *http.Request) *http.Response {
			if r.URL.Host != "api.openverse.org" {
				t.Errorf("unexpected origin %s", r.URL.Host)
			}
			if r.URL.Path == "/v1/images/" {
				return response(200, ovData)
			}
			res := response(200, "not an image")
			if test == "redirect" {
				res.StatusCode = 302
				res.Header.Set("Location", "https://example.com/photo")
			}
			if test == "oversized" {
				res.ContentLength = 3 << 20
			}
			return res
		}))
		if r := call(t, mux, "search?q=lake&source=openverse", "", 200); !strings.Contains(r, "Some previews") {
			t.Fatal(test)
		}
	}
}
