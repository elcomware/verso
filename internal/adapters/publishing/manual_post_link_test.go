package publishing

import (
	"net/http"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	publishingdb "github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

func TestManualPostLink(t *testing.T) {
	ctx := t.Context()
	db := database(t, ":memory:")
	repo := publishingdb.New(db)
	now := time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC)
	q := core.Queue{Store: repo, Now: func() time.Time { return now }}
	mux := http.NewServeMux()
	register(mux, q)
	const base = "/api/deliveries"
	create := func(id, channel string) {
		api(t, mux, "POST", base, map[string]any{"id": id, "project": "Coastal Forms", "channel": channel, "caption": "Local synthetic " + id, "image": photo(t, "jpeg")}, 200)
	}
	confirm := func(id, link string, expected int) {
		api(t, mux, "POST", base+"/"+id+"/confirm", map[string]any{"posted": true, "manualPostLink": link}, expected)
	}
	create("existing", "instagram")
	// Legacy clients without a supplied link still work.
	api(t, mux, "POST", base+"/existing/confirm", map[string]bool{"posted": true}, 200)
	// Rehearse the old schema with a pre-existing manual confirmation, then
	// apply the idempotent additive migration twice.
	if _, err := db.Exec("DROP TRIGGER confirm_manual_post_link; ALTER TABLE deliveries DROP COLUMN manual_post_link"); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := repo.Migrate(); err != nil {
			t.Fatal(err)
		}
	}
	create("proof", "instagram")
	const link = "https://www.instagram.com/p/VersoReview03_test/"
	for _, bad := range []string{
		"http://www.instagram.com/p/Test/", "javascript:alert(1)", "https://www.instagram.com.evil.test/p/Test/",
		"https://www.instagram.com@evil.test/p/Test/", "https://evil.test@www.instagram.com/p/Test/",
		"https://www.instagram.com:443/p/Test/", "https://www.instagram.com/p/Test/?token=private",
		"https://www.instagram.com/p/../Test/", "https://www.instagram.com/p/%2E%2E/",
		"https://www.instagram.com/p/Test/#fragment", "https://www.instagram.com/p/Test/extra",
		"https://www.linkedin.com/feed/update/urn:li:share:242/",
	} {
		confirm("proof", bad, 400)
	}
	rows, err := repo.List(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range rows {
		if r.ID == "proof" && (r.Status != core.Manual || r.ManualPostLink != "" || r.ConfirmedAt != nil) {
			t.Fatalf("invalid input mutated delivery: %+v", r)
		}
		if r.ID == "existing" && (r.Status != core.Confirmed || r.ManualPostLink != "" || r.ConfirmedAt == nil) {
			t.Fatalf("legacy confirmation changed: %+v", r)
		}
	}
	confirm("proof", " "+link+" ", 200)
	confirm("proof", "https://www.instagram.com/p/Another/", 409)
	if _, err := db.Exec("UPDATE deliveries SET manual_post_link='altered' WHERE id='proof'"); err == nil {
		t.Fatal("confirmed link mutable")
	}
	rows, err = repo.List(ctx)
	if err != nil {
		t.Fatal(err)
	}
	seen := false
	for _, r := range rows {
		if r.ID == "proof" {
			seen = true
			if r.Status != core.Confirmed || r.ManualPostLink != link || r.ConfirmedAt == nil || r.VerifiedAt != nil || r.Receipt != "" || r.Auto {
				t.Fatalf("wrong manual evidence: %+v", r)
			}
		}
	}
	if !seen {
		t.Fatal("missing confirmation")
	}
	create("unsupported", "mastodon")
	confirm("unsupported", link, 400)
	confirm("unsupported", "", 200)
}
