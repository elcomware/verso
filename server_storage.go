//go:build server

package main

import (
	"context"
	"crypto/rand"
	"database/sql"
	"errors"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/accountbridge"
	"github.com/elcomware/verso/internal/adapters/httpapi"
	"github.com/elcomware/verso/internal/adapters/postgres"
	"github.com/elcomware/verso/internal/adapters/sqlite"
	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/billing"
	"github.com/elcomware/verso/internal/features"
	"github.com/elcomware/verso/internal/kit"
	"github.com/elcomware/verso/internal/plans"
	"github.com/elcomware/verso/internal/projectsync"
)

var errStageConfig = errors.New("invalid project store configuration: use SQLite or a separate local PostgreSQL staging profile")
var errStageOpen = errors.New("PostgreSQL staging unavailable: check server build, local socket, peer access and paired profile")
var socketPath = regexp.MustCompile(`^/[A-Za-z0-9_./-]+$`)
var databaseName = regexp.MustCompile(`^[a-z][a-z0-9_]{0,62}$`)

// A separate single-user loopback rehearsal. PostgreSQL is local, using the
// operator's Unix socket and peer authentication. No DSN or password is accepted
// from a command line, browser, project, or workspace identifier.
func serverStorage(dir, store string) (http.Handler, func(), error) {
	socket, hasSocket := os.LookupEnv("STUDIO_PROJECT_PG_SOCKET")
	dbName, hasDB := os.LookupEnv("STUDIO_PROJECT_PG_DATABASE")
	for _, entry := range os.Environ() {
		name, _, _ := strings.Cut(entry, "=")
		if strings.HasPrefix(name, "STUDIO_PROJECT_PG_") && name != "STUDIO_PROJECT_PG_SOCKET" && name != "STUDIO_PROJECT_PG_DATABASE" {
			return nil, nil, errStageConfig
		}
	}
	if store == "sqlite" && !hasSocket && !hasDB {
		return studioHandler(dir)
	}
	if store != "postgres" || !allowPreview || !socketPath.MatchString(socket) || filepath.Clean(socket) != socket ||
		!databaseName.MatchString(dbName) || dir == "" || billing.Configured() || accountURL != "" ||
		os.Getenv("STUDIO_ACCOUNT_URL") != "" || os.Getenv("STUDIO_PUBLISHER_ACCOUNT_ID") != "" || os.Getenv("STUDIO_PACK_DIRECTORY") != "" {
		return nil, nil, errStageConfig
	}
	// lib/pq can inherit authentication and connection parameters from PG*.
	// Do not let process defaults silently change this private composition.
	for _, value := range os.Environ() {
		if strings.HasPrefix(value, "PG") {
			return nil, nil, errStageConfig
		}
	}
	db, err := sql.Open("postgres", "host="+socket+" port=5432 dbname="+dbName+" sslmode=disable connect_timeout=4")
	if err != nil {
		return nil, nil, errStageOpen
	}
	db.SetMaxOpenConns(2)
	db.SetMaxIdleConns(1)
	h, stop, err := projectStage(dir, db)
	if err != nil {
		db.Close()
		return nil, nil, errStageOpen
	}
	return h, func() { stop(); db.Close() }, nil
}

// projectStage borrows the pool. Workspace changes close their queue and local
// state but cannot close the shared pool or select a namespace supplied by HTTP.
func projectStage(dataDir string, db *sql.DB) (http.Handler, func(), error) {
	root, err := fs.Sub(bundle, "frontend/dist")
	if err != nil {
		return nil, nil, err
	}
	flags, err := features.Read(root)
	if err != nil {
		return nil, nil, err
	}
	flags = flags.Without(omittedArticles | omittedPlanner | omittedPacks | features.Google | features.Drive | features.AI | features.Plans)
	rules, err := plans.ReadBuild(root)
	if err != nil {
		return nil, nil, err
	}
	build := release{Set: flags, build: rules}
	dir := filepath.Join(dataDir, "postgres-stage")
	if !allowPreview || db == nil || dataDir == "" || !flags.Enabled(features.Teams) || !flags.Enabled(features.Planner) {
		return nil, nil, errStageConfig
	}
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	if err = postgres.Init(ctx, db); err != nil {
		return nil, nil, errStageOpen
	}
	// Pair each local queue with exactly one project database, including
	// across dump/restore. Pointing an existing profile at another DB fails.
	if _, err = db.ExecContext(ctx, "CREATE TABLE IF NOT EXISTS studio_stage_identity (slot INTEGER PRIMARY KEY CHECK(slot=1), id TEXT NOT NULL)"); err != nil {
		return nil, nil, errStageOpen
	}
	if _, err = db.ExecContext(ctx, "INSERT INTO studio_stage_identity(slot,id) VALUES(1,$1) ON CONFLICT(slot) DO NOTHING", rand.Text()); err != nil {
		return nil, nil, errStageOpen
	}
	var identity string
	if err = db.QueryRowContext(ctx, "SELECT id FROM studio_stage_identity WHERE slot=1").Scan(&identity); err != nil || identity == "" {
		return nil, nil, errStageOpen
	}
	if err = privateStageDirectory(dir); err != nil {
		return nil, nil, err
	}
	config := accountbridge.Config{Directory: dir, Device: deviceName, Features: flags}
	config.Open = func(path string, connected bool, policy plans.Source, cloud projectsync.Remote) (http.Handler, func(), error) {
		if connected || cloud != nil || policy != nil {
			return nil, nil, errStageConfig
		}
		return build.stageWorkspace(path, db, identity)
	}
	api, stop, err := accountbridge.Standalone(config, false)
	if err != nil {
		return nil, nil, err
	}
	mux := http.NewServeMux()
	mux.Handle("/api/", flags.Protect(api))
	mux.Handle("/", http.FileServerFS(root))
	return mux, stop, nil
}

func privateStageDirectory(path string) error {
	if err := os.MkdirAll(path, 0700); err != nil {
		return err
	}
	info, err := os.Lstat(path)
	if err != nil || !info.IsDir() || info.Mode().Perm()&0077 != 0 {
		return errStageConfig
	}
	return nil
}

func (b release) stageWorkspace(path string, pool *sql.DB, identity string) (http.Handler, func(), error) {
	if err := privateStageDirectory(path); err != nil {
		return nil, nil, err
	}
	state, err := sqlite.Open(filepath.Join(path, "state.db"))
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
	if _, err = db.Exec("CREATE TABLE IF NOT EXISTS stage_binding (slot INTEGER PRIMARY KEY CHECK(slot=1), cluster TEXT NOT NULL, workspace TEXT NOT NULL)"); err != nil {
		return nil, nil, err
	}
	if _, err = db.Exec("INSERT OR IGNORE INTO stage_binding(slot,cluster,workspace) VALUES(1,?,?)", identity, rand.Text()); err != nil {
		return nil, nil, err
	}
	var key string
	if err = db.QueryRow("SELECT workspace FROM stage_binding WHERE slot=1 AND cluster=?", identity).Scan(&key); err != nil {
		return nil, nil, errStageOpen
	}
	repo, err := postgres.New(pool, key)
	if err != nil {
		return nil, nil, err
	}
	mux := http.NewServeMux()
	httpapi.Mount(mux, application.Studio{Repo: repo, Now: time.Now}, nil)
	mountGuestStatus(mux, true)
	if err = kit.Mount(mux, db); err != nil {
		return nil, nil, err
	}
	source := func(context.Context) plans.Rules { return b.build.Apply(plans.Free, nil) }
	if err = b.mountArticles(mux, db, source); err != nil {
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
