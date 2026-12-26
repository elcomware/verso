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

	"github.com/elcomware/social-studio/internal/adapters/httpapi"
	"github.com/elcomware/social-studio/internal/adapters/sqlite"
	"github.com/elcomware/social-studio/internal/application"
	"github.com/elcomware/social-studio/internal/billing"
	"github.com/elcomware/social-studio/internal/kit"
	"github.com/elcomware/social-studio/internal/publishing"
)

//go:embed all:frontend/dist
var bundle embed.FS

func studioHandler(dataDir string) (http.Handler, func(), error) {
	if err := os.MkdirAll(dataDir, 0700); err != nil {
		return nil, nil, err
	}
	repo, err := sqlite.Open(filepath.Join(dataDir, "studio.db"))
	if err != nil {
		return nil, nil, err
	}
	root, err := fs.Sub(bundle, "frontend/dist")
	if err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	mux := http.NewServeMux()
	httpapi.Mount(mux, application.Studio{Repo: repo, Now: time.Now})
	if err := kit.Mount(mux, repo.DB); err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	access, err := studioAccess(mux, repo.DB)
	if err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	stop, err := publishing.Mount(mux, repo.DB, access)
	if err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	mux.Handle("/api/", http.NotFoundHandler())
	mux.Handle("/", http.FileServerFS(root))
	return mux, func() { stop(); repo.DB.Close() }, nil
}

// The private alpha is unlocked only before an operator configures licensing.
// Store builds never expose the direct activation endpoints.
func studioAccess(mux *http.ServeMux, db *sql.DB) (func(context.Context) bool, error) {
	mobile := runtime.GOOS == "ios" || runtime.GOOS == "android"
	configured := strings.TrimSpace(os.Getenv("STUDIO_FREEMIUS_PRODUCT_ID")) != "" || strings.TrimSpace(os.Getenv("STUDIO_FREEMIUS_PRO_PLAN_IDS")) != ""
	var offers string
	if !allowPreview && !mobile {
		offers = os.Getenv("STUDIO_FREEMIUS_PACKS")
	}
	if err := billing.MountCatalog(mux, offers); err != nil {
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
