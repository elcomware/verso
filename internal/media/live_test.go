package media_test

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"testing"

	"github.com/elcomware/social-studio/internal/adapters/native"
	"github.com/elcomware/social-studio/internal/media"
	"github.com/elcomware/social-studio/internal/media/core"
)

// Opt in to one interactive query and a single selected import per provider.
// The ordinary test suite never needs network access or credentials.
func TestOnlineImage(t *testing.T) {
	source := os.Getenv("STUDIO_TEST_IMAGE_SOURCE")
	if source == "" {
		t.Skip("Set STUDIO_TEST_IMAGE_SOURCE to explicitly test an online catalog")
	}
	mux := http.NewServeMux()
	media.Mount(mux)
	r, err := native.Dispatch(context.Background(), mux, "GET", "/api/media/search?q=beach&source="+source, "", nil)
	if err != nil || r.Status != 200 {
		t.Fatalf("search: %v %d %.250s", err, r.Status, r.Body)
	}
	var result core.Result
	if err := json.Unmarshal([]byte(r.Body), &result); err != nil || len(result.Items) == 0 {
		t.Fatalf("No available items. %v %v", err, result.Warnings)
	}
	t.Logf("Retrieved %d previews. %v", len(result.Items), result.Warnings)
	r, err = native.Dispatch(context.Background(), mux, "POST", "/api/media/import", `{"id":"`+result.Items[0].ID+`"}`, map[string]string{"Content-Type": "application/json"})
	if err != nil || r.Status != 200 {
		t.Fatalf("import: %v %d %.200s", err, r.Status, r.Body)
	}
	var image core.Item
	if json.Unmarshal([]byte(r.Body), &image) != nil || image.DataURL == "" {
		t.Fatal("no image data")
	}
	t.Logf("Imported %s %s %dx%d", image.Source, image.License, image.Width, image.Height)
}
