package media

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/elcomware/social-studio/internal/media/core"
)

const pixabayData = `{"totalHits":48,"hits":[{"type":"photo","tags":"Blue, Coast","pageURL":"https://pixabay.com/photos/beach-81/","user":"Lee","userImageURL":"https://example.invalid/private","imageWidth":1500,"imageHeight":1000,"previewURL":"https://cdn.pixabay.com/photo/blue_150.jpg","largeImageURL":"https://pixabay.com/get/blue_1280.jpg"}]}`
const testPixabayKey = "pixabay-test-key-345"

func pixabayDir(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	for _, v := range []string{"XDG_CACHE_HOME", "HOME", "LocalAppData"} {
		t.Setenv(v, dir)
	}
	return dir
}

func TestPixabayNative(t *testing.T) {
	dir := pixabayDir(t)
	var calls, previews, imports atomic.Int32
	var imageData bytes.Buffer
	if err := png.Encode(&imageData, image.NewRGBA(image.Rect(0, 0, 60, 40))); err != nil {
		t.Fatal(err)
	}
	client := fake(func(r *http.Request) *http.Response {
		q := r.URL.Query()
		if r.Header.Get("Authorization") != "" || r.URL.Scheme != "https" {
			t.Error("wrong credentials or scheme")
		}
		if r.URL.Path == "/api/" {
			if r.URL.Host != "pixabay.com" || q.Get("key") != testPixabayKey || q.Get("q") != "Lomé & sky" || q.Get("safesearch") != "true" || q.Get("image_type") != "photo" || q.Get("orientation") != "horizontal" || q.Get("page") != "2" || q.Get("per_page") != "10" {
				t.Error("bad request filters")
			}
			calls.Add(1)
			return response(200, pixabayData)
		}
		if q.Has("key") {
			t.Error("key sent to image origin")
		}
		switch r.URL.String() {
		case "https://cdn.pixabay.com/photo/blue_150.jpg":
			previews.Add(1)
		case "https://pixabay.com/get/blue_1280.jpg":
			imports.Add(1)
		default:
			t.Error("unexpected endpoint")
		}
		return response(200, imageData.String())
	})
	path := "search?q=Lom%C3%A9+%26+sky&source=pixabay&page=2&license=stock&orientation=landscape"
	disabled := http.NewServeMux()
	mount(disabled, credentials{}, client)
	call(t, disabled, path, "", 503)
	var lastID string
	for range 2 {
		mux := http.NewServeMux()
		mount(mux, credentials{pixabay: testPixabayKey}, client)
		if raw := call(t, mux, "sources", "", 200); !strings.Contains(raw, "Pixabay") || strings.Contains(raw, testPixabayKey) {
			t.Fatal("source exposure")
		}
		call(t, mux, strings.Replace(path, "stock", "public", 1), "", 400)
		raw := call(t, mux, path, "", 200)
		var result core.Result
		if json.Unmarshal([]byte(raw), &result) != nil || len(result.Items) != 1 || !result.More || strings.Contains(raw, testPixabayKey) || strings.Contains(raw, "blue_1280") {
			t.Fatal("incorrect results")
		}
		it := result.Items[0]
		if it.ID == "" || it.ID == lastID || it.Source != "pixabay" || it.License != "Pixabay Content License" || !strings.Contains(it.Attribution, "Lee via Pixabay") || !strings.Contains(it.Attribution, it.SourceURL) || !strings.Contains(it.Attribution, it.LicenseURL) {
			t.Error("attribution or ticket")
		}
		if lastID == "" {
			if imports.Load() != 0 {
				t.Fatal("original prefetched")
			}
			answer := call(t, mux, "import", `{"id":"`+it.ID+`"}`, 200)
			if !strings.Contains(answer, "data:image/jpeg;base64,") || !strings.Contains(answer, it.Attribution) {
				t.Error("missing JPEG or attribution")
			}
		} else {
			call(t, mux, "import", `{"id":"`+lastID+`"}`, 410)
		}
		lastID = it.ID
	}
	if calls.Load() != 1 || previews.Load() != 2 || imports.Load() != 1 {
		t.Fatal("cross-workspace cache or unexpected request")
	}
	files, _ := filepath.Glob(filepath.Join(dir, "*", "*", "*.db"))
	if len(files) != 1 {
		files, _ = filepath.Glob(filepath.Join(dir, "Library", "Caches", "*", "*", "*.db"))
	}
	if len(files) != 1 {
		t.Fatal("persistent cache not found")
	}
	data, err := os.ReadFile(files[0])
	if err != nil || bytes.Contains(data, []byte(testPixabayKey)) || bytes.Contains(data, []byte("Lomé")) || bytes.Contains(data, []byte("example.invalid")) {
		t.Fatal("cache privacy")
	}
}

func TestPixabayCacheAndQuota(t *testing.T) {
	pixabayDir(t)
	var calls atomic.Int32
	client := &http.Client{Transport: fake(func(r *http.Request) *http.Response {
		calls.Add(1)
		res := response(200, `{"totalHits":0,"hits":[]}`)
		switch r.URL.Query().Get("q") {
		case "limit":
			res.Header.Set("X-RateLimit-Remaining", "0")
			res.Header.Set("X-RateLimit-Reset", "7")
		case "blocked":
			return response(429, testPixabayKey)
		}
		return res
	})}
	now := time.Now()
	p := newPixabay(client, testPixabayKey)
	p.now = func() time.Time { return now }
	search := func(q string, expected error) {
		t.Helper()
		_, _, err := p.Search(context.Background(), core.Query{Text: q, Page: 1}, 10)
		if err != expected {
			t.Errorf("%s: %v, want %v", q, err, expected)
		}
	}
	var wg sync.WaitGroup
	for range 4 {
		wg.Go(func() { search("same", nil) })
	}
	wg.Wait()
	now = now.Add(24*time.Hour - time.Second)
	search("same", nil)
	if calls.Load() != 1 {
		t.Fatal("cache duration or duplicate request")
	}
	now = now.Add(time.Second)
	search("same", nil)
	if calls.Load() != 2 {
		t.Fatal("expired page")
	}
	search("limit", nil)
	search("same", nil)
	search("other", core.ErrLimited)
	now = now.Add(7 * time.Second)
	search("blocked", core.ErrLimited)
	now = now.Add(59 * time.Second)
	search("blocked", core.ErrLimited)
	if calls.Load() != 4 {
		t.Fatal("ignored retry delay")
	}
	now = now.Add(time.Second)
	for i := range 100 {
		search(strconv.Itoa(i), nil)
	}
	search("too many", core.ErrLimited)
	if calls.Load() != 104 {
		t.Fatal("rolling quota exceeded")
	}
	now = now.Add(time.Minute)
	search("too many", nil)
}

func TestPixabayRejectedResults(t *testing.T) {
	pixabayDir(t)
	for i, change := range [][2]string{
		{"cdn.pixabay.com", "example.org"}, {"pixabay.com/get/", "pixabay.com/api/"},
		{"pixabay.com/photos/", "example.org/photos/"}, {"\"photo\"", "\"illustration\""}, {"Lee", ""},
	} {
		mux := http.NewServeMux()
		mount(mux, credentials{pixabay: testPixabayKey}, fake(func(r *http.Request) *http.Response {
			if r.URL.Path != "/api/" {
				t.Error("ineligible preview")
			}
			if r.URL.Query().Get("orientation") != "vertical" {
				t.Error("expected portrait")
			}
			portrait := strings.Replace(pixabayData, "1500", "700", 1)
			return response(200, strings.Replace(portrait, change[0], change[1], 1))
		}))
		raw := call(t, mux, "search?source=pixabay&orientation=portrait&q="+strconv.Itoa(i), "", 200)
		if !strings.Contains(raw, `"items":[]`) {
			t.Error("wrong match")
		}
	}
}
