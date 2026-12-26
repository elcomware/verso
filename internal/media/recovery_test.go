package media

import (
	"bytes"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/elcomware/social-studio/internal/media/core"
)

func smallPreview(t *testing.T) string {
	t.Helper()
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 96, 64))); err != nil {
		t.Fatal(err)
	}
	return buf.String()
}

func TestLicensedProviderFallbacks(t *testing.T) {
	picture := smallPreview(t)
	for _, tc := range []struct {
		source, license string
		count           int32
	}{
		{"openverse", "CC BY 4.0", 1}, {"wikimedia", "CC0 1.0", 1}, {"artic", "Public domain", 2},
	} {
		t.Run(tc.source, func(t *testing.T) {
			mux := http.NewServeMux()
			var backups atomic.Int32
			mount(mux, credentials{openverse: "private-key"}, fake(func(r *http.Request) *http.Response {
				if r.URL.Path != "/v1/images/" && r.Header.Get("Authorization") != "" {
					t.Error("key reached photo host")
				}
				switch r.URL.Host {
				case "api.openverse.org":
					if r.URL.Path == "/v1/images/" {
						return response(200, strings.Replace(ovData, "full.jpg", "7525/123456789_abce1234_b.jpg", 1))
					}
					if strings.HasSuffix(r.URL.Path, "/thumb/") {
						return response(404, "")
					}
				case "live.staticflickr.com":
					switch r.URL.Path {
					case "/7525/123456789_abce1234_n.jpg":
						backups.Add(1)
					case "/7525/123456789_abce1234_b.jpg":
						if backups.Load() == 0 {
							t.Error("original prefetched")
						}
					default:
						t.Error("unexpected image", r.URL)
					}
					return response(200, picture)
				case "commons.wikimedia.org":
					q := r.URL.Query()
					if q.Get("generator") == "search" {
						return response(200, `{"error":{"code":"cirrussearch-too-busy-error"}}`)
					}
					if q.Get("generator") != "allimages" || q.Get("gaiprefix") != "Lake" || q.Get("gailimit") != "10" || q.Has("gsrsearch") || q.Get("iiextmetadatafilter") == "" {
						t.Error("incorrect fallback")
					}
					backups.Add(1)
					return response(200, strings.Replace(wikiData, `{"query"`, `{"continue":{"gaicontinue":"next"},"query"`, 1))
				case "thumb.wikimedia.org":
					return response(200, picture)
				case "api.artic.edu":
					if r.Header.Get("AIC-User-Agent") != userAgent {
						t.Error("missing contact header")
					}
					return response(200, museumData)
				case "www.artic.edu":
					switch {
					case strings.HasSuffix(r.URL.Path, "/400,/0/default.jpg"), strings.HasSuffix(r.URL.Path, "/1686,/0/default.jpg"):
						return response(404, "")
					case strings.HasSuffix(r.URL.Path, "/843,/0/default.jpg"):
						backups.Add(1)
						return response(200, picture)
					}
				}
				t.Error("unexpected request", r.URL)
				return response(500, "")
			}))
			raw := call(t, mux, "search?source="+tc.source+"&q=lake", "", 200)
			var result core.Result
			if err := json.Unmarshal([]byte(raw), &result); err != nil || len(result.Items) != 1 || result.Items[0].Source != tc.source || len(result.Warnings) != 0 || (tc.source == "wikimedia" && result.More) || strings.Contains(raw, "private-key") {
				t.Fatalf("search %v %.330s", err, raw)
			}
			item := result.Items[0]
			var imported core.Item
			raw = call(t, mux, "import", `{"id":"`+item.ID+`"}`, 200)
			if json.Unmarshal([]byte(raw), &imported) != nil || imported.DataURL == "" || imported.Attribution != item.Attribution || imported.Source != tc.source || imported.License != tc.license || backups.Load() != tc.count {
				t.Fatalf("import %.200s", raw)
			}
		})
	}
}

func TestStopAtProviderRefusal(t *testing.T) {
	for _, status := range []int{403, 429} {
		mux := http.NewServeMux()
		var attempts atomic.Int32
		mount(mux, credentials{}, fake(func(r *http.Request) *http.Response {
			if r.URL.Host == "api.artic.edu" {
				return response(200, museumData)
			}
			attempts.Add(1)
			return response(status, "private-key")
		}))
		raw := call(t, mux, "search?q=lake&source=artic", "", 200)
		var result core.Result
		if json.Unmarshal([]byte(raw), &result) != nil || len(result.Warnings) != 1 || strings.Contains(raw, "private-key") || len(result.Items) != 0 || attempts.Load() != 1 {
			t.Fatalf("failure %d: %.220s", status, raw)
		}
	}
}

func TestSearchOverlapsFastThumbnailsWithSlowProviders(t *testing.T) {
	picture := smallPreview(t)
	mux := http.NewServeMux()
	previewed := make(chan struct{})
	mount(mux, credentials{}, fake(func(r *http.Request) *http.Response {
		switch r.URL.Host {
		case "api.artic.edu":
			return response(200, museumData)
		case "www.artic.edu":
			close(previewed)
			return response(200, picture)
		case "commons.wikimedia.org":
			select {
			case <-previewed:
			case <-time.After(3 * time.Second):
				t.Error("fast previews blocked by a second provider")
			}
			return response(200, wikiData)
		case "thumb.wikimedia.org":
			return response(200, picture)
		default:
			t.Error("other source", r.URL)
		}
		return response(500, "")
	}))
	var result core.Result
	if json.Unmarshal([]byte(call(t, mux, "search?source=wikimedia,artic&q=lake", "", 200)), &result) != nil || len(result.Items) != 2 || result.Items[0].Source != "wikimedia" || result.Items[1].Source != "artic" {
		t.Error("interleaving changed with network response order")
	}
}
