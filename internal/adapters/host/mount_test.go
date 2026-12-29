//go:build server

package host

import (
	"database/sql"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"testing/fstest"

	"github.com/elcomware/verso/internal/adapters/media"
)

// Run with any combination of studio_no_* tags. An absent or older web
// manifest must not reintroduce omitted routes, tables or queue workers.
func TestStudioReleaseCompiledModules(t *testing.T) {
	for _, name := range []string{
		"STUDIO_ACCOUNT_URL", "STUDIO_PUBLISHER_ACCOUNT_ID", "STUDIO_FREEMIUS_PRODUCT_ID", "STUDIO_FREEMIUS_CHECKOUT_PLAN_ID",
		"STUDIO_FREEMIUS_PRO_PLAN_IDS", "STUDIO_FREEMIUS_MINI_PLAN_IDS", "STUDIO_FREEMIUS_MAX_PLAN_IDS", "STUDIO_FREEMIUS_ULTIMATE_PLAN_IDS",
	} {
		t.Setenv(name, "")
	}
	for _, manifest := range []string{"", `{"disabled":[]}`, `{"disabled":["planner","ai"]}`} {
		dir := t.TempDir()
		files := fstest.MapFS{}
		draftOnly := false
		if manifest != "" {
			files["features.json"] = &fstest.MapFile{Data: []byte(manifest)}
			draftOnly = manifest != `{"disabled":[]}`
		}
		h, stop, err := fixtureHost().studioRelease(dir, files)
		if err != nil {
			t.Fatal(err)
		}
		hasPlanner := omittedPlanner == 0 && !draftOnly
		hasArticles, hasPacks := omittedArticles == 0, omittedPacks == 0
		for route, enabled := range map[string]bool{
			"media/sources": true, "projects": true, "billing": true, "kits": true,
			"media/generation/engines": media.GenerationBuilt && !draftOnly,
			"deliveries":               hasPlanner, "channels": hasPlanner,
			"articles": hasArticles, "articles/due": hasArticles && hasPlanner,
			"pack-catalog": hasPacks, "pack-media": hasPacks,
		} {
			w := httptest.NewRecorder()
			h.ServeHTTP(w, httptest.NewRequest("GET", "/api/"+route, nil))
			want := 404
			if enabled {
				want = 200
			}
			if w.Code != want {
				t.Errorf("manifest %q GET %s: got %d want %d", manifest, route, w.Code, want)
			}
		}
		stop()
		db, err := sql.Open("sqlite", filepath.Join(dir, "studio.db"))
		if err != nil {
			t.Fatal(err)
		}
		for name, enabled := range map[string]bool{"articles": hasArticles, "deliveries": hasPlanner, "media_installed": hasPacks} {
			var present bool
			if err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name=?)", name).Scan(&present); err != nil || present != enabled {
				t.Errorf("manifest %q table %s: got %v want %v (%v)", manifest, name, present, enabled, err)
			}
		}
		if err := db.Close(); err != nil {
			t.Fatal(err)
		}
	}
}
