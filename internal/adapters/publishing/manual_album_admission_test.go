package publishing

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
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

func TestPersistedClosedManualAlbumCandidateCannotUseLegacyHTTP(t *testing.T) {
	db := database(t, ":memory:")
	if err := migrations.SQLiteProjects(db); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec("INSERT INTO projects(id,name,revision,updated,document) VALUES(?,?,?,?,?)", "closed-project", "Closed", 1, 0, []byte(`{"contentType":"carousel","pages":[{"id":"one"},{"id":"two"}]}`)); err != nil {
		t.Fatal(err)
	}
	repo := publishingdb.New(db)
	now := time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC)
	target, err := repo.AddProfile(t.Context(), core.Target{Channel: "linkedin", Name: "Test target", Handle: "test-target", Kind: "organisation"})
	if err != nil {
		t.Fatal(err)
	}
	record, err := repo.StageManualAlbumReviewCandidate(t.Context(), "closed-project", 1, []core.ManualAlbumInput{
		{PageID: "one", Alt: "One", Image: photo(t, "png")}, {PageID: "two", Alt: "Two", Image: photo(t, "png")},
	}, core.ManualAlbumReviewInput{ID: "closed", Project: "Closed", Caption: "Synthetic test", Audience: "public", Target: target, ScheduledAt: now, TimeZone: "UTC", LocalTime: "2027-01-01T12:00"}, now)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := repo.RecordManualAlbumReviewAcknowledgement(t.Context(), record.ID, record.Fingerprint, "Test reviewer", true, now); err != nil {
		t.Fatal(err)
	}
	q := core.Queue{Store: repo, Now: func() time.Time { return now }}
	mux := http.NewServeMux()
	register(mux, q)
	if got := api(t, mux, "GET", "/api/deliveries", nil, 200); got != "[]\n" {
		t.Fatalf("candidate visible %s", got)
	}
	api(t, mux, "GET", "/api/deliveries/closed/media", nil, 404)
	api(t, mux, "POST", "/api/deliveries/closed/approve", map[string]any{"reviewed": true, "approver": "Test reviewer", "fingerprint": record.Fingerprint}, 409)
	api(t, mux, "POST", "/api/deliveries/closed/confirm", map[string]any{"posted": true}, 409)
	api(t, mux, "POST", "/api/deliveries/closed/handoff", map[string]any{"id": "fallback"}, 409)
	api(t, mux, "POST", "/api/deliveries/closed/replace", map[string]any{"id": "other", "scheduledAt": now.Add(time.Hour), "auto": false}, 409)
	api(t, mux, "POST", "/api/deliveries", map[string]any{"id": "single", "channel": "linkedin", "project": "Single", "image": photo(t, "png"), "auto": false}, 200)
	if jobs, err := repo.List(t.Context()); err != nil || len(jobs) != 1 || jobs[0].ID != "single" {
		t.Fatal("legacy queue changed", jobs, err)
	}
}
