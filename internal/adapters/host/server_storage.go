//go:build server

package host

import (
	"context"
	"database/sql"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/elcomware/verso/internal/adapters/accountbridge"
	"github.com/elcomware/verso/internal/adapters/httpapi"
	"github.com/elcomware/verso/internal/adapters/kit"
	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/domain/plans"
	features "github.com/elcomware/verso/internal/infrastructure/release"
	"github.com/elcomware/verso/internal/ports/hosting"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func (h runtimeHost) serverStorage(dir, store string) (http.Handler, func(), error) {
	db, err := h.Storage.OpenServer(store, hosting.StorageOptions{Directory: dir, AllowPreview: allowPreview, BillingConfigured: h.Payments.Configured(), AccountURL: h.AccountURL})
	if err != nil {
		return nil, nil, err
	}
	if db == nil {
		return h.studioHandler(dir)
	}
	api, stop, err := h.projectStage(dir, db)
	if err != nil {
		db.Close()
		return nil, nil, hosting.ErrStageOpen
	}
	return api, func() { stop(); db.Close() }, nil
}

// projectStage borrows the pool. Workspace changes close their queue and local
// state but cannot close the shared pool or select a namespace supplied by HTTP.
func (h runtimeHost) projectStage(dataDir string, db *sql.DB) (http.Handler, func(), error) {
	root, err := fs.Sub(h.Assets, "frontend/dist")
	if err != nil {
		return nil, nil, err
	}
	flags, err := features.Read(root)
	if err != nil {
		return nil, nil, err
	}
	flags = flags.Without(omittedArticles | omittedPlanner | omittedPacks | features.Google | features.Drive | features.AI | features.Plans)
	rules, err := features.ReadBuild(root)
	if err != nil {
		return nil, nil, err
	}
	build := release{Services: h.Services, Set: flags, build: rules}
	dir := filepath.Join(dataDir, "postgres-stage")
	if !allowPreview || db == nil || dataDir == "" || !flags.Enabled(features.Teams) || !flags.Enabled(features.Planner) {
		return nil, nil, hosting.ErrStageConfig
	}
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	identity, err := h.Storage.StageIdentity(ctx, db)
	if err != nil {
		return nil, nil, err
	}
	if err = privateStageDirectory(dir); err != nil {
		return nil, nil, err
	}
	config := accountbridge.Config{Directory: dir, Device: deviceName, Features: flags}
	config.Open = func(path string, connected bool, policy plans.Source, cloud projectsync.Remote) (http.Handler, func(), error) {
		if connected || cloud != nil || policy != nil {
			return nil, nil, hosting.ErrStageConfig
		}
		return build.stageWorkspace(path, db, identity)
	}
	api, stop, err := accountbridge.Standalone(config, false)
	if err != nil {
		return nil, nil, err
	}
	mux := http.NewServeMux()
	mux.Handle("/api/", flags.Protect(api))
	mountHostNotices(mux, root)
	mux.Handle("/", http.FileServerFS(root))
	return mux, stop, nil
}

func privateStageDirectory(path string) error {
	if err := os.MkdirAll(path, 0700); err != nil {
		return err
	}
	info, err := os.Lstat(path)
	if err != nil || !info.IsDir() || info.Mode().Perm()&0077 != 0 {
		return hosting.ErrStageConfig
	}
	return nil
}

func (b release) stageWorkspace(path string, pool *sql.DB, identity string) (http.Handler, func(), error) {
	if err := privateStageDirectory(path); err != nil {
		return nil, nil, err
	}
	if err := prepareLibrary(path); err != nil {
		return nil, nil, err
	}
	state, err := b.OpenWorkspace(filepath.Join(path, "state.db"))
	if err != nil {
		return nil, nil, err
	}
	db := state.DB
	success := false
	defer func() {
		if !success {
			db.Close()
		}
	}()
	key, err := b.Storage.StageWorkspace(db, identity)
	if err != nil {
		return nil, nil, err
	}
	repo, err := b.Storage.StageProjects(pool, key)
	if err != nil {
		return nil, nil, err
	}
	mux := http.NewServeMux()
	httpapi.Mount(mux, application.ProjectService{Repo: repo, Now: time.Now}, nil)
	mountGuestStatus(mux, true)
	if err = kit.Mount(mux, db); err != nil {
		return nil, nil, err
	}
	source := func(context.Context) plans.Rules { return b.build.Apply(plans.Free, nil) }
	if err = b.mountArticles(mux, db, source, allowPreview); err != nil {
		return nil, nil, err
	}
	if err = b.mountCatalog(mux); err != nil {
		return nil, nil, err
	}
	if err = b.mountPacks(mux, db, path, source); err != nil {
		return nil, nil, err
	}
	stop, err := b.mountPlanner(mux, db, func(context.Context) bool { return false }, false, nil)
	if err != nil {
		return nil, nil, err
	}
	success = true
	return mux, func() { stop(); db.Close() }, nil
}
