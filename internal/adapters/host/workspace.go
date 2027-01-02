package host

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/adapters/accountbridge"
	"github.com/elcomware/verso/internal/adapters/campaign"
	"github.com/elcomware/verso/internal/adapters/draftset"
	"github.com/elcomware/verso/internal/adapters/httpapi"
	"github.com/elcomware/verso/internal/adapters/kit"
	"github.com/elcomware/verso/internal/adapters/media"
	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/payments/gateways"
	features "github.com/elcomware/verso/internal/infrastructure/release"
	"github.com/elcomware/verso/internal/ports/hosting"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

// Runtime belongs to one process. Parallel tests use independent factories.
type runtimeHost struct{ hosting.Services }

const mobile = runtime.GOOS == "ios" || runtime.GOOS == "android"

func (h runtimeHost) studioHandler(dataDir string) (http.Handler, func(), error) {
	return h.embeddedStudio(dataDir, nil)
}

func (h runtimeHost) embeddedStudio(dataDir string, d hosting.Journal) (http.Handler, func(), error) {
	root, err := fs.Sub(h.Assets, "frontend/dist")
	if err != nil {
		return nil, nil, err
	}
	return h.startRelease(dataDir, root, d)
}

// A release can remove a provider, but cannot turn a private workspace
// into a local publisher or recover an account's grants for a guest.
type release struct {
	hosting.Services
	features.Set
	build           plans.Build
	restrictedGuest bool
	direct          *deviceLicense
	deviceRoot      string
	diagnostics     hosting.Journal
}

// The verified installation belongs to this device. Client data stores never
// receive a copy of the activation key or claim another device slot.
type deviceLicense struct {
	mux  *http.ServeMux
	tier func(context.Context) plans.Tier
}

func (b release) licensedWorkspaces(c accountbridge.Config) (http.Handler, func(), error) {
	if err := os.MkdirAll(c.Directory, 0700); err != nil {
		return nil, nil, err
	}
	root, err := b.OpenWorkspace(filepath.Join(c.Directory, "studio.db"))
	if err != nil {
		return nil, nil, err
	}
	license := &deviceLicense{mux: http.NewServeMux()}
	license.tier, err = b.studioAccess(license.mux, root.DB)
	if err != nil {
		root.DB.Close()
		return nil, nil, err
	}
	b.direct = license
	c.Open = b.openStudio
	c.InstallationTier = license.tier
	var h http.Handler
	var close func()
	if c.Features.Enabled(features.Google) {
		// Local keeps Web on the standalone path without native Google.
		h, close, err = accountbridge.Local(c)
	} else {
		h, close, err = accountbridge.Standalone(c, true)
	}
	if err != nil {
		root.DB.Close()
		return nil, nil, err
	}
	return h, func() { close(); root.DB.Close() }, nil
}

func (h runtimeHost) studioRelease(dataDir string, root fs.FS) (http.Handler, func(), error) {
	return h.startRelease(dataDir, root, nil)
}

func (h runtimeHost) startRelease(dataDir string, root fs.FS, d hosting.Journal) (http.Handler, func(), error) {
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
	rules, err := features.ReadBuild(root)
	if err != nil {
		return nil, nil, err
	}
	var prices map[plans.Tier]gateways.PublicPrice
	if deviceName == "Web" && flags.Enabled(features.Plans) {
		prices, err = gateways.PublicPrices(os.Getenv(gateways.PublicPriceEnvironment))
		if err != nil {
			return nil, nil, err
		}
	}
	build := release{Services: h.Services, Set: flags, build: rules, deviceRoot: dataDir, diagnostics: d}
	endpoint := strings.TrimSpace(os.Getenv("STUDIO_ACCOUNT_URL"))
	if endpoint == "" {
		endpoint = h.AccountURL
	}
	publisher := strings.TrimSpace(os.Getenv("STUDIO_PUBLISHER_ACCOUNT_ID"))
	direct := h.Payments.Configured()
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
		PublisherID: publisher, Features: flags, Build: rules,
		Mobile: mobile, Commercial: !allowPreview || build.restrictedGuest, Open: build.openStudio,
		CopyGuestPoster: build.copyGuestPoster, LocalRestore: true,
	}
	switch {
	case endpoint != "":
		api, stop, err = accountbridge.New(config)
	case flags.Enabled(features.Teams) && !config.Commercial && !direct && publisher == "":
		api, stop, err = accountbridge.Configurable(config)
	case (!direct || build.restrictedGuest) && publisher == "":
		api, stop, err = accountbridge.Local(config)
	case direct && publisher == "" && !mobile && (flags.Enabled(features.Teams) || flags.Enabled(features.Google) && config.Device != "Web"):
		api, stop, err = build.licensedWorkspaces(config)
	default:
		api, stop, err = build.openStudio(dataDir, true, nil, nil)
	}
	if err != nil {
		return nil, nil, err
	}
	mux := http.NewServeMux()
	mux.Handle("/api/", flags.Protect(accountbridge.WithPublicPrices(api, prices)))
	mountHostNotices(mux, root)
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
	if err := prepareLibrary(dataDir); err != nil {
		return nil, nil, err
	}
	repo, err := b.OpenWorkspace(filepath.Join(dataDir, "studio.db"))
	if err != nil {
		return nil, nil, err
	}
	mux := http.NewServeMux()
	if b.restrictedGuest && source == nil {
		connected = false
		source = func(context.Context) plans.Rules { return b.build.Apply(plans.Free, nil) }
		mountGuestStatus(mux, false)
	}
	var syncer projectsync.Synchronizer
	if cloud != nil {
		syncer = &syncservice.Service{Local: repo.Projects, Remote: cloud}
	}
	mountDeviceLibrary(mux, dataDir, repo.DB)
	httpapi.MountUpdateChannels(mux, os.Getenv("VERSO_UPDATE_MANIFEST_URL"), os.Getenv("VERSO_UPDATE_MANIFEST_PUBLIC_KEY"), os.Getenv("VERSO_UPDATE_PREVIEW_MANIFEST_URL"), os.Getenv("VERSO_UPDATE_PREVIEW_MANIFEST_PUBLIC_KEY"))
	owner := cloud == nil && ownerWorkspace(b.deviceRoot, dataDir, ownerWorkspaceID)
	httpapi.Mount(mux, application.ProjectService{Owner: owner, Repo: repo.Projects, Now: time.Now}, syncer)
	// The planner retains its existing verified publishing checks. Local
	// feature grants never change publication authority or the editor preview.
	publishSource := source
	var tier func(context.Context) plans.Tier
	if b.direct != nil {
		mux.Handle("/api/billing", b.direct.mux)
		mux.Handle("/api/billing/", b.direct.mux)
		mux.Handle("/api/pack-catalog", b.direct.mux)
		tier = b.direct.tier
	} else if source == nil {
		tier, err = b.studioAccess(mux, repo.DB)
	} else {
		err = b.mountCatalog(mux)
	}
	if err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	preview := tier != nil && allowPreview && !b.Payments.Configured()
	if tier != nil {
		source = func(ctx context.Context) plans.Rules { return b.build.Apply(tier(ctx), nil) }
	}
	mountMedia := media.Mount
	if !b.Enabled(features.AI) {
		mountMedia = media.MountSearch
	}
	if source == nil || tier != nil && !b.build.Restricts("assets.online", "ai") {
		mountMedia(mux)
	} else {
		mediaMux := http.NewServeMux()
		mountMedia(mediaMux)
		mux.HandleFunc("/api/media/", func(w http.ResponseWriter, r *http.Request) {
			generation := strings.HasPrefix(r.URL.Path, "/api/media/generation/")
			if (generation && source(r.Context())["ai"] != 1) || (!generation && source(r.Context())["assets.online"] != 1) {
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
	if err := b.mountPacks(mux, repo.DB, dataDir, source); err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	if err := b.mountArticles(mux, repo.DB, source, preview); err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	// Compound creation is local, private and never calls the sync or
	// publication adapters. Only the explicit unlicensed preview host has
	// the existing unlocked preview allowance; connected rules are real.
	creationRules := source
	if preview {
		creationRules = func(context.Context) plans.Rules { return b.build.Apply(plans.Ultimate, nil) }
	}
	var applyRules plans.Source
	// Remote approval state cannot be checked atomically in the local DB.
	if b.Enabled(features.Agent) && cloud == nil {
		applyRules = creationRules
	}
	if err := campaign.MountScopedWithApply(mux, repo.DB, owner, b.Enabled(features.Articles), b.Enabled(features.Video), applyRules); err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	if b.Enabled(features.Agent) {
		if err := draftset.Mount(mux, repo.DB, creationRules, b.Enabled(features.Articles), b.Enabled(features.Video)); err != nil {
			repo.DB.Close()
			return nil, nil, err
		}
	}
	// A standalone release uses the same network and immediate/scheduled
	// switches at enqueue and dispatch as a hosted account. Provider and
	// workspace authorisation remain separate.
	plannerRules := publishSource
	if tier != nil && !preview && publishSource == nil {
		plannerRules = source
	}
	stop, err := b.mountPlanner(mux, repo.DB, nil, connected, plannerRules)
	if err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	mux.Handle("/api/", http.NotFoundHandler())
	// Only the original personal device store may manage diagnostics. Signed-in
	// profiles and local client stores have separate roots and no such routes.
	if b.diagnostics != nil && dataDir == b.deviceRoot && publishSource == nil && cloud == nil && !b.restrictedGuest {
		leave := b.diagnostics.Mount(mux)
		return b.diagnostics.Observe(mux), func() { leave(); stop(); repo.DB.Close() }, nil
	}
	return mux, func() { stop(); repo.DB.Close() }, nil
}

// The private alpha is unlocked only before an operator configures licensing.
// Store builds never expose the direct activation endpoints.
func (b release) studioAccess(mux *http.ServeMux, db *sql.DB) (func(context.Context) plans.Tier, error) {
	configured := b.Payments.Configured()
	if err := b.mountCatalog(mux); err != nil {
		return nil, err
	}
	if configured && !mobile && b.Enabled(features.Plans) {
		return b.Payments.Mount(mux, db, allowPreview)
	}
	mountGuestStatus(mux, allowPreview)
	return func(context.Context) plans.Tier { return plans.Free }, nil
}

func mountGuestStatus(mux *http.ServeMux, preview bool) {
	mux.HandleFunc("GET /api/billing", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(map[string]any{"tier": "free", "configured": false, "preview": preview})
	})
}
