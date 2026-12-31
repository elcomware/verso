//go:build !server && !android && !ios

package host

import (
	"database/sql"
	"net/http"

	"github.com/elcomware/verso/internal/adapters/native"
	"github.com/wailsapp/wails/v3/pkg/application"
)

func mountDeviceLibrary(mux *http.ServeMux, root string, db *sql.DB) {
	mux.Handle("/api/device-library", native.NewLibrary(root, db, func() (string, error) {
		app := application.Get()
		return app.Dialog.OpenFile().SetTitle("Choose asset folder · Choisir le dossier des ressources").
			CanChooseFiles(false).CanChooseDirectories(true).CanCreateDirectories(true).
			AttachToWindow(app.Window.Current()).PromptForSingleSelection()
	}))
}
