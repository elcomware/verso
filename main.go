package main

import (
	"context"
	"database/sql"
	"embed"
	"encoding/json"
	"errors"
	"github.com/elcomware/social-studio/internal/projectsync"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/elcomware/social-studio/internal/accountbridge"
	"github.com/elcomware/social-studio/internal/adapters/httpapi"
	"github.com/elcomware/social-studio/internal/adapters/sqlite"
	"github.com/elcomware/social-studio/internal/application"
	"github.com/elcomware/social-studio/internal/articles"
	"github.com/elcomware/social-studio/internal/billing"
	"github.com/elcomware/social-studio/internal/kit"
	"github.com/elcomware/social-studio/internal/media"
	"github.com/elcomware/social-studio/internal/packmedia"
	"github.com/elcomware/social-studio/internal/plans"
	"github.com/elcomware/social-studio/internal/publishing"
)

//go:embed all:frontend/dist
var bundle embed.FS

// Set the public origin at build time for native distributions, including
// mobile platforms without an operator-managed process environment.
var accountURL string

const mobile = runtime.GOOS == "ios" || runtime.GOOS == "android"

func studioHandler(dataDir string) (http.Handler, func(), error) {
	root, err := fs.Sub(bundle, "frontend/dist")
	if err != nil {
		return nil, nil, err
	}
	endpoint := strings.TrimSpace(os.Getenv("STUDIO_ACCOUNT_URL"))
	if endpoint == "" {
		endpoint = accountURL
	}
	var api http.Handler
	var stop func()
	config := accountbridge.Config{
		Origin: endpoint, Directory: dataDir, Device: deviceName,
		PublisherID: strings.TrimSpace(os.Getenv("STUDIO_PUBLISHER_ACCOUNT_ID")),
		Mobile:      mobile, Commercial: !allowPreview, Open: openStudio,
	}
	switch {
	case endpoint != "":
		api, stop, err = accountbridge.New(config)
	case allowPreview && !billing.Configured() && config.PublisherID == "":
		api, stop, err = accountbridge.Configurable(config)
	default:
		api, stop, err = openStudio(dataDir, true, nil, nil)
	}
	if err != nil {
		return nil, nil, err
	}
	mux := http.NewServeMux()
	mux.Handle("/api/", api)
	files := http.FileServerFS(root)
	// Android Wails requests /index.html and rejects redirects. Serve the
	// root internally so FileServerFS does not return its usual 301 to ./.
	mux.Handle("/index.html", http.StripPrefix("/index.html", files))
	mux.Handle("/", files)
	return mux, stop, nil
}

func openStudio(dataDir string, connected bool, source plans.Source, cloud projectsync.Remote) (http.Handler, func(), error) {
	if err := os.MkdirAll(dataDir, 0700); err != nil {
		return nil, nil, err
	}
	repo, err := sqlite.Open(filepath.Join(dataDir, "studio.db"))
	if err != nil {
		return nil, nil, err
	}
	mux := http.NewServeMux()
	var syncer *projectsync.Service
	if cloud != nil {
		syncer = &projectsync.Service{Local: repo, Remote: cloud}
	}
	httpapi.Mount(mux, application.Studio{Repo: repo, Now: time.Now}, syncer)
	if source == nil {
		media.Mount(mux)
	} else {
		mediaMux := http.NewServeMux()
		media.Mount(mediaMux)
		mux.HandleFunc("/api/media/", func(w http.ResponseWriter, r *http.Request) {
			if !strings.HasPrefix(r.URL.Path, "/api/media/generation/") && source(r.Context())["assets.online"] != 1 {
				http.Error(w, `{"error":"Online media unavailable for this plan."}`, 403)
				return
			}
			mediaMux.ServeHTTP(w, r)
		})
	}
	if err := kit.Mount(mux, repo.DB); err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	// The account bridge supplies a remote only for a signed-in profile,
	// even with project transfer disabled. The history stays in that profile's
	// local database. Guests retain personal kits without an approval route.
	if cloud != nil {
		if err := kit.MountReleases(mux, repo.DB); err != nil {
			repo.DB.Close()
			return nil, nil, err
		}
	}
	var access func(context.Context) bool
	if source == nil {
		access, err = studioAccess(mux, repo.DB)
	} else {
		err = mountCatalog(mux)
	}
	if err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	if err := packmedia.Mount(mux, repo.DB, dataDir, source); err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	if err := articles.MountPolicy(mux, repo.DB, source); err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	stop, err := publishing.MountPolicy(mux, repo.DB, access, connected, source)
	if err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	mux.Handle("/api/", http.NotFoundHandler())
	return mux, func() { stop(); repo.DB.Close() }, nil
}

// The private alpha is unlocked only before an operator configures licensing.
// Store builds never expose the direct activation endpoints.
func studioAccess(mux *http.ServeMux, db *sql.DB) (func(context.Context) bool, error) {
	configured := billing.Configured()
	if err := mountCatalog(mux); err != nil {
		return nil, err
	}
	if configured && !mobile {
		if !allowPreview && os.Getenv("STUDIO_FREEMIUS_SANDBOX") != "false" {
			return nil, errors.New("commercial builds require a production licensing configuration")
		}
		return billing.MountWithAccess(mux, db)
	}
	mux.HandleFunc("GET /api/billing", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(map[string]any{"tier": "free", "configured": false, "preview": allowPreview})
	})
	return func(context.Context) bool { return allowPreview }, nil
}

func mountCatalog(mux *http.ServeMux) error {
	var offers string
	if !allowPreview && !mobile && os.Getenv("STUDIO_FREEMIUS_SANDBOX") == "false" {
		offers = os.Getenv("STUDIO_FREEMIUS_PACKS")
	}
	return billing.MountCatalog(mux, offers, deviceName)
}
