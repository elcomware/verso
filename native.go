//go:build !server

package main

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"

	"github.com/elcomware/social-studio/internal/adapters/native"
	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed packaging/icon.png
var icon []byte

// Bridge is the entire exported native surface. All destination paths come
// from the OS file picker or the mobile application's private share folder.
type Bridge struct {
	api    http.Handler
	output native.Exporter
}

func (b *Bridge) Request(ctx context.Context, method, path, body string, headers map[string]string) (native.Reply, error) {
	return native.Dispatch(ctx, b.api, method, path, body, headers)
}
func (b *Bridge) Begin(name string, size int64) (bool, error) { return b.output.Begin(name, size) }
func (b *Bridge) Append(offset int64, chunk string) error     { return b.output.Append(offset, chunk) }
func (b *Bridge) Finish() (string, error)                     { return b.output.Finish() }
func (b *Bridge) Abort()                                      { b.output.Abort() }

const phone = runtime.GOOS == "android" || runtime.GOOS == "ios"

func userDirectory() (string, error) {
	if phone {
		root := application.Mobile.StoragePath()
		if root == "" {
			return "", errors.New("device storage is unavailable")
		}
		return root, nil
	}
	if override := os.Getenv("STUDIO_DATA_DIR"); override != "" {
		return override, nil
	}
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "Elcomware", "SocialStudio"), nil
}

func shareFile(path, mime string) error {
	payload, err := json.Marshal(map[string]string{"url": (&url.URL{Scheme: "file", Path: path}).String(), "mime": mime})
	if err != nil {
		return err
	}
	application.Mobile.Share(string(payload))
	return nil
}

func main() {
	dir, err := userDirectory()
	if err != nil {
		log.Fatal(err)
	}
	handler, closeStore, err := studioHandler(dir)
	if err != nil {
		log.Fatal(err)
	}
	bridge := &Bridge{api: handler}
	app := application.New(application.Options{
		Name:                        "Elcomware Social Studio",
		Description:                 "Offline social design and export",
		Icon:                        icon,
		Assets:                      application.AssetOptions{Handler: handler},
		Services:                    []application.Service{application.NewService(bridge)},
		OnShutdown:                  func() { bridge.Abort(); closeStore() },
		Mac:                         application.MacOptions{ApplicationShouldTerminateAfterLastWindowClosed: true},
		Linux:                       application.LinuxOptions{ApplicationID: "com.elcomware.socialstudio"},
		IOS:                         application.IOSOptions{DisableBounce: true, EnableInlineMediaPlayback: true, DisableLinkPreview: true},
		DisableDefaultSignalHandler: phone,
	})
	window := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title: "Elcomware Social Studio", URL: "/", Width: 1380, Height: 900,
		BackgroundColour: application.NewRGB(15, 19, 27),
	})
	if phone {
		bridge.output.Choose = native.ShareFolder(dir)
		bridge.output.Share = shareFile
	} else {
		bridge.output.Choose = func(name string) (string, error) {
			return app.Dialog.SaveFile().SetFilename(name).AddFilter("Export", "*"+filepath.Ext(name)).AttachToWindow(window).PromptForSingleSelection()
		}
	}
	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
