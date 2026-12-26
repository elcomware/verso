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

	"github.com/elcomware/social-studio/internal/media/core"
)

func TestSelectedSourcesOnly(t *testing.T) {
	var picture bytes.Buffer
	if err := png.Encode(&picture, image.NewRGBA(image.Rect(0, 0, 32, 32))); err != nil {
		t.Fatal(err)
	}
	var museum, commons, preview atomic.Int32
	mux := http.NewServeMux()
	mount(mux, credentials{openverse: "private-key"}, fake(func(r *http.Request) *http.Response {
		switch r.URL.Host {
		case "api.artic.edu":
			museum.Add(1)
			return response(200, museumData)
		case "www.artic.edu":
			preview.Add(1)
			return response(200, picture.String())
		case "commons.wikimedia.org":
			commons.Add(1)
			return response(429, "")
		default:
			t.Errorf("unexpected provider %s", r.URL.Host)
			return response(500, "")
		}
	}))
	// One successful provider, one disabled provider and one over quota.
	raw := call(t, mux, "search?q=sunset&source=artic%2Cpexels%2Cwikimedia", "", 200)
	var result core.Result
	if err := json.Unmarshal([]byte(raw), &result); err != nil {
		t.Fatal(err)
	}
	if len(result.Items) != 1 || result.Items[0].Source != "artic" || len(result.Sources) != 3 || len(result.Warnings) != 1 || strings.Contains(raw, "private-key") {
		t.Fatalf("unexpected search %.260s", raw)
	}
	for i, want := range []core.SourceResult{{ID: "artic", Status: "ok", Count: 1}, {ID: "pexels", Status: "unavailable"}, {ID: "wikimedia", Status: "error"}} {
		got := result.Sources[i]
		if got.ID != want.ID || got.Count != want.Count || got.Status != want.Status || (got.Message == "") != (i == 0) {
			t.Errorf("result %d = %+v", i, got)
		}
	}
	if museum.Load() != 1 || preview.Load() != 1 || commons.Load() != 1 {
		t.Fatal("wrong requests for selected providers")
	}
	// The licence excludes museum records without calling its API.
	raw = call(t, mux, "search?q=lake&source=artic,wikimedia&license=by", "", 429)
	var failure struct {
		Error   string              `json:"error"`
		Sources []core.SourceResult `json:"sources"`
	}
	if json.Unmarshal([]byte(raw), &failure) != nil || failure.Error == "" || len(failure.Sources) != 2 || failure.Sources[0].Status != "unavailable" || failure.Sources[1].Status != "error" || museum.Load() != 1 || commons.Load() != 2 {
		t.Errorf("expected licence and quota statuses: %.240s", raw)
	}
}

func TestInvalidSelectionNeverStartsSearch(t *testing.T) {
	mux := http.NewServeMux()
	mount(mux, credentials{}, fake(func(*http.Request) *http.Response {
		t.Error("unexpected network call")
		return response(500, "")
	}))
	for _, selection := range []string{"", ",artic", "artic,", "artic,,wikimedia", "artic,missing", "artic,artic", "all,artic", "artic,all", "artic&source=wikimedia", "artic,+wikimedia"} {
		call(t, mux, "search?q=water&source="+selection, "", 400)
	}
	for _, tt := range []struct {
		source string
		code   int
	}{{"artic&license=stock", 400}, {"pixabay,pexels", 503}} {
		raw := call(t, mux, "search?q=water&source="+tt.source, "", tt.code)
		if !strings.Contains(raw, `"status":"unavailable"`) {
			t.Fatalf("no unavailable status: %s", raw)
		}
	}
}
