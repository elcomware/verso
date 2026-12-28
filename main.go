package main

import (
	"embed"
	"log"

	"github.com/elcomware/verso/internal/adapters/host"
	"github.com/elcomware/verso/internal/bootstrap"
)

//go:embed all:frontend/dist packaging/assets/icon.png
var assets embed.FS

// The native packaging scripts supply the public origin at link time.
var accountURL string

func main() {
	if err := bootstrap.Run(assets, accountURL, host.Run); err != nil {
		log.Fatal(err)
	}
}
