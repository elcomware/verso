package main

import (
	"context"
	"database/sql"
	"embed"
	"encoding/json"
	"errors"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/accountbridge"
	"github.com/elcomware/verso/internal/adapters/httpapi"
	"github.com/elcomware/verso/internal/adapters/sqlite"
	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/billing"
	"github.com/elcomware/verso/internal/diagnostics"
	"github.com/elcomware/verso/internal/features"
	"github.com/elcomware/verso/internal/kit"
	"github.com/elcomware/verso/internal/media"
	"github.com/elcomware/verso/internal/plans"
	"github.com/elcomware/verso/internal/projectsync"
)

//go:embed all:frontend/dist
var bundle embed.FS

// Set the public origin at build time for native distributions, including
// mobile platforms without an operator-managed process environment.
var accountURL string

const mobile = runtime.GOOS == "ios" || runtime.GOOS == "android"

func studioHandler(dataDir string) (http.Handler, func(), error) {
	return embeddedStudio(dataDir, nil)
}

func embeddedStudio(dataDir string, d *diagnostics.Log) (http.Handler, func(), error) {
	root, err := fs.Sub(bundle, "frontend/dist")
	if err != nil {
		return nil, nil, err
	}
	return startRelease(dataDir, root, d)
}

// A release can remove a provider, but cannot turn a private workspace
// into a local publisher or recover an account's grants for a guest.
type release struct {
	features.Set
	restrictedGuest bool
	direct          *deviceLicense
	deviceRoot      string
	diagnostics     *diagnostics.Log
}

// The verified installation belongs to this device. Client data stores never
// receive a copy of the activation key or claim another device slot.
type deviceLicense struct {
	mux    *http.ServeMux
	access func(context.Context) bool
}

func (b release) licensedWorkspaces(c accountbridge.Config) (http.Handler, func(), error) {
	if err := os.MkdirAll(c.Directory, 0700); err != nil {
		return nil, nil, err
	}
	root, err := sqlite.Open(filepath.Join(c.Directory, "studio.db"))
	if err != nil {
		return nil, nil, err
	}
	license := &deviceLicense{mux: http.NewServeMux()}
	license.access, err = b.studioAccess(license.mux, root.DB)
	if err != nil {
		root.DB.Close()
		return nil, nil, err
	}
	b.direct = license
	c.Open = b.openStudio
	h, close, err := accountbridge.Standalone(c, true)
	if err != nil {
		root.DB.Close()
		return nil, nil, err
	}
	return h, func() { close(); root.DB.Close() }, nil
}

func studioRelease(dataDir string, root fs.FS) (http.Handler, func(), error) {
	return startRelease(dataDir, root, nil)
}

func startRelease(dataDir string, root fs.FS, d *diagnostics.Log) (http.Handler, func(), error) {
	flags, err := features.Read(root)
	if err != nil {
		return nil, nil, err
	}
	// A stale web manifest cannot expose a compiled-out operation or let it
	// reach a private service through one of the workspace aliases.
	flags = flags.Without(omittedArticles | omittedPacks | omittedPlanner)
	if !media.GenerationBuilt {
		flags = flags.Without(features.AI)
	}
	build := release{Set: flags, deviceRoot: dataDir, diagnostics: d}
	endpoint := strings.TrimSpace(os.Getenv("STUDIO_ACCOUNT_URL"))
	if endpoint == "" {
		endpoint = accountURL
	}
	publisher := strings.TrimSpace(os.Getenv("STUDIO_PUBLISHER_ACCOUNT_ID"))
	direct := billing.Configured()
	if !flags.Enabled(features.Teams) {
		// A private host can also have been selected from an alpha's settings.
		// Never read that session, use its provider keys or modify the selection.
		_, err := os.Stat(filepath.Join(dataDir, "account-origin.txt"))
		build.restrictedGuest = endpoint != "" || publisher != "" || !errors.Is(err, os.ErrNotExist)
		endpoint, publisher = "", ""
	}
	if endpoint == "" && direct && !flags.Enabled(features.Plans) {
		build.restrictedGuest = true
	}
	var api http.Handler
	var stop func()
	config := accountbridge.Config{
		Origin: endpoint, Directory: dataDir, Device: deviceName,
		PublisherID: publisher, Features: flags,
		Mobile: mobile, Commercial: !allowPreview || build.restrictedGuest, Open: build.openStudio,
	}
	switch {
	case endpoint != "":
		api, stop, err = accountbridge.New(config)
	case flags.Enabled(features.Teams) && !config.Commercial && !direct && publisher == "":
		api, stop, err = accountbridge.Configurable(config)
	case (!direct || build.restrictedGuest) && publisher == "":
		api, stop, err = accountbridge.Local(config)
	case direct && flags.Enabled(features.Teams) && publisher == "" && !mobile:
		api, stop, err = build.licensedWorkspaces(config)
	default:
		api, stop, err = build.openStudio(dataDir, true, nil, nil)
	}
	if err != nil {
		return nil, nil, err
	}
	mux := http.NewServeMux()
	mux.Handle("/api/", flags.Protect(api))
	files := http.FileServerFS(root)
	// Android Wails requests /index.html and rejects redirects. Serve the
	// root internally so FileServerFS does not return its usual 301 to ./.
	mux.Handle("/index.html", http.StripPrefix("/index.html", files))
	mux.Handle("/", files)
	return mux, stop, nil
}

func (b release) openStudio(dataDir string, connected bool, source plans.Source, cloud projectsync.Remote) (http.Handler, func(), error) {
	if err := os.MkdirAll(dataDir, 0700); err != nil {
		return nil, nil, err
	}
	repo, err := sqlite.Open(filepath.Join(dataDir, "studio.db"))
	if err != nil {
		return nil, nil, err
	}
	mux := http.NewServeMux()
	if b.restrictedGuest && source == nil {
		connected = false
		source = func(context.Context) plans.Rules { return plans.Default().Matrix[plans.Free] }
		mountGuestStatus(mux, false)
	}
	var syncer *projectsync.Service
	if cloud != nil {
		syncer = &projectsync.Service{Local: repo, Remote: cloud}
	}
	httpapi.Mount(mux, application.Studio{Repo: repo, Now: time.Now}, syncer)
	mountMedia := media.Mount
	if !b.Enabled(features.AI) {
		mountMedia = media.MountSearch
	}
	if source == nil {
		mountMedia(mux)
	} else {
		mediaMux := http.NewServeMux()
		mountMedia(mediaMux)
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
	if b.direct != nil {
		mux.Handle("/api/billing", b.direct.mux)
		mux.Handle("/api/billing/", b.direct.mux)
		mux.Handle("/api/pack-catalog", b.direct.mux)
		access = b.direct.access
	} else if source == nil {
		access, err = b.studioAccess(mux, repo.DB)
	} else {
		err = b.mountCatalog(mux)
	}
	if err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	if err := b.mountPacks(mux, repo.DB, dataDir, source); err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	if err := b.mountArticles(mux, repo.DB, source); err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	stop, err := b.mountPlanner(mux, repo.DB, access, connected, source)
	if err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	mux.Handle("/api/", http.NotFoundHandler())
	// Only the original personal device store may manage diagnostics. Signed-in
	// profiles and local client stores have separate roots and no such routes.
	if b.diagnostics != nil && dataDir == b.deviceRoot && source == nil && cloud == nil && !b.restrictedGuest {
		leave := b.diagnostics.Mount(mux)
		return b.diagnostics.Observe(mux), func() { leave(); stop(); repo.DB.Close() }, nil
	}
	return mux, func() { stop(); repo.DB.Close() }, nil
}

// The private alpha is unlocked only before an operator configures licensing.
// Store builds never expose the direct activation endpoints.
func (b release) studioAccess(mux *http.ServeMux, db *sql.DB) (func(context.Context) bool, error) {
	configured := billing.Configured()
	if err := b.mountCatalog(mux); err != nil {
		return nil, err
	}
	if configured && !mobile && b.Enabled(features.Plans) {
		if !allowPreview && os.Getenv("STUDIO_FREEMIUS_SANDBOX") != "false" {
			return nil, errors.New("commercial builds require a production licensing configuration")
		}
		return billing.MountWithAccess(mux, db)
	}
	mountGuestStatus(mux, allowPreview)
	return func(context.Context) bool { return allowPreview }, nil
}

func mountGuestStatus(mux *http.ServeMux, preview bool) {
	mux.HandleFunc("GET /api/billing", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(map[string]any{"tier": "free", "configured": false, "preview": preview})
	})
}
