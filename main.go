package main

import (
	"embed"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/elcomware/social-studio/internal/adapters/httpapi"
	"github.com/elcomware/social-studio/internal/adapters/sqlite"
	"github.com/elcomware/social-studio/internal/application"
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
	stop, err := publishing.Mount(mux, repo.DB)
	if err != nil {
		repo.DB.Close()
		return nil, nil, err
	}
	mux.Handle("/api/", http.NotFoundHandler())
	mux.Handle("/", http.FileServerFS(root))
	return mux, func() { stop(); repo.DB.Close() }, nil
}
