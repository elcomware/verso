package publishing

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	publishingdb "github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

func TestManualAlbumHTTPAdmissionRemainsClosed(t *testing.T) {
	db := database(t, ":memory:")
	repo := publishingdb.New(db)
	q := core.Queue{Store: repo, Now: time.Now}
	mux := http.NewServeMux()
	register(mux, q)
	for _, field := range []string{"images", "album", "albumProof", "imageSetProof"} {
		body := map[string]any{"id": "candidate", "channel": "linkedin", "project": "Carousel",
			"image": photo(t, "png"), "auto": false, field: map[string]any{"proof": "not accepted"}}
		api(t, mux, "POST", "/api/deliveries", body, 400)
	}
	for _, method := range []string{"POST", "GET"} {
		for _, path := range []string{"/api/manual-albums", "/api/manual-albums/proof/archive", "/api/deliveries/candidate/album", "/api/deliveries/candidate/archive"} {
			req := httptest.NewRequest(method, path, nil)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != 404 {
				t.Fatalf("unexpected public album endpoint %s: %d", path, rec.Code)
			}
		}
	}
	if jobs, err := repo.List(t.Context()); err != nil || len(jobs) != 0 {
		t.Fatalf("partial delivery: %v %v", jobs, err)
	}
	// A normal existing single-image manual delivery still works.
	api(t, mux, "POST", "/api/deliveries", map[string]any{"id": "single", "channel": "linkedin", "project": "Single", "image": photo(t, "png"), "auto": false}, 200)
	if jobs, err := repo.List(t.Context()); err != nil || len(jobs) != 1 || jobs[0].ID != "single" {
		t.Fatalf("legacy manual delivery: %v %v", jobs, err)
	}
}
