//go:build !server

package host

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"sync/atomic"

	"github.com/elcomware/verso/internal/adapters/native"
	"github.com/elcomware/verso/internal/domain/telemetry"
	"github.com/elcomware/verso/internal/ports/hosting"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// Bridge is the entire exported native surface. All destination paths come
// from the OS file picker or the mobile application's private share folder.
type Bridge struct {
	api    http.Handler
	output native.Exporter
	input  incoming
	guard  atomic.Bool
	logs   hosting.Journal
}

func (b *Bridge) Request(ctx context.Context, method, path, body string, headers map[string]string) (native.Reply, error) {
	if b.logs != nil {
		ctx = b.logs.IPC(ctx)
	}
	reply, err := native.Dispatch(ctx, b.api, method, path, body, headers)
	return reply, b.failure(telemetry.DispatchFailed, err)
}

func (b *Bridge) failure(code telemetry.Code, err error) error {
	if b.logs != nil && err != nil && !errors.Is(err, context.Canceled) {
		b.logs.Record(code)
	}
	// Keep personal paths and temporary file names out of native export errors.
	if err != nil && code != telemetry.DispatchFailed {
		var path *os.PathError
		var link *os.LinkError
		if errors.As(err, &path) || errors.As(err, &link) {
			return errors.New("VERSO_EXPORT_DESTINATION")
		}
	}
	return err
}

// Open a configured Google authorisation in the mobile system browser.
func (b *Bridge) OpenGoogle(address string) error {
	u, err := url.Parse(address)
	if err != nil || u.Scheme != "https" || u.Host != "accounts.google.com" || u.User != nil || u.EscapedPath() != "/o/oauth2/v2/auth" || u.Fragment != "" || u.Query().Get("state") == "" {
		return errors.New("invalid Google address")
	}
	application.Mobile.OpenURL(address)
	return nil
}
func (b *Bridge) Begin(name string, size int64) (bool, error) {
	ok, err := b.output.Begin(name, size)
	return ok, b.failure(telemetry.ExportOpenFailed, err)
}
func (b *Bridge) Append(offset int64, chunk string) error {
	return b.failure(telemetry.ExportWriteFailed, b.output.Append(offset, chunk))
}
func (b *Bridge) Finish() (string, error) {
	out, err := b.output.Finish()
	return out, b.failure(telemetry.ExportFinishFailed, err)
}
func (b *Bridge) Abort() { b.output.Abort() }

// The webview arms this hook only after its save handler is listening.
func (b *Bridge) SetCloseGuard(active bool) { b.guard.Store(active) }

func windowOptions(mobile bool) application.WebviewWindowOptions {
	o := application.WebviewWindowOptions{
		Title: "Verso", URL: "/", Width: 1380, Height: 900,
		BackgroundColour: application.NewRGB(32, 34, 38),
	}
	if !mobile {
		o.URL = "/?host=desktop"
		if os.Getenv("STUDIO_QUICK_START") == "post" {
			o.URL += "&start=post"
		}
		o.Frameless = true
		o.MinWidth, o.MinHeight = 820, 530
	}
	return o
}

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
	return profileDir(dir, false), nil
}

func shareFile(path, mime string) error {
	payload, err := json.Marshal(map[string]string{"url": (&url.URL{Scheme: "file", Path: path}).String(), "mime": mime})
	if err != nil {
		return err
	}
	application.Mobile.Share(string(payload))
	return nil
}

func Run(services hosting.Services) error {
	h := runtimeHost{services}
	dir, err := userDirectory()
	if err != nil {
		return err
	}
	icon, err := services.Assets.ReadFile("packaging/assets/icon.png")
	if err != nil {
		return err
	}
	logs, err := h.OpenJournal(dir, true)
	if err != nil {
		return err
	}
	defer logs.End()
	handler, closeStore, err := h.embeddedStudio(dir, logs)
	if err != nil {
		logs.Record(telemetry.StorageFailed)
		logs.Close()
		return err
	}
	bridge := &Bridge{api: handler, logs: logs}
	shutdown := sync.OnceFunc(func() { bridge.Abort(); bridge.input.Lock(); bridge.input.close(); bridge.input.Unlock(); closeStore() })
	defer shutdown()
	app := application.New(application.Options{
		Name:         "Verso",
		Description:  "Offline social design and export",
		Icon:         icon,
		Assets:       application.AssetOptions{Handler: handler},
		Services:     []application.Service{application.NewService(bridge)},
		OnShutdown:   shutdown,
		PostShutdown: logs.Close,
		PanicHandler: func(*application.PanicDetails) { logs.Record(telemetry.Panic) },
		Mac:          application.MacOptions{ApplicationShouldTerminateAfterLastWindowClosed: true},
		// Stable desktop application ID matches previously installed launchers.
		Linux:                       application.LinuxOptions{ApplicationID: "com.elcomware.socialstudio"},
		IOS:                         application.IOSOptions{DisableBounce: true, EnableInlineMediaPlayback: true, DisableLinkPreview: true},
		DisableDefaultSignalHandler: phone,
	})
	options := windowOptions(phone)
	setDesktopDisplayName(options.Title)
	window := app.Window.NewWithOptions(options)
	if !phone {
		if len(os.Args) == 2 {
			bridge.input.enqueue(os.Args[1])
		}
		folder := os.Getenv("VERSO_OPEN_DIR")
		if stat, err := os.Stat(folder); !filepath.IsAbs(folder) || err != nil || !stat.IsDir() {
			folder, _ = os.UserHomeDir()
		}
		var folderMu sync.Mutex
		bridge.input.choose = func() (string, error) {
			folderMu.Lock()
			start := folder
			folderMu.Unlock()
			path, err := app.Dialog.OpenFile().SetTitle("Open Verso · Ouvrir Verso").SetDirectory(start).ShowHiddenFiles(true).CanChooseFiles(true).
				AddFilter("Verso · .verso / .versopack", "*"+native.ProjectExtension+";*"+native.PackExtension+";*.VERSO;*.VERSOPACK").
				AddFilter("All files / Tous les fichiers", "*").AttachToWindow(window).PromptForSingleSelection()
			if err == nil && path != "" {
				folderMu.Lock()
				folder = filepath.Dir(path)
				folderMu.Unlock()
			}
			return path, err
		}
		window.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
			if bridge.guard.Load() {
				e.Cancel()
				window.EmitEvent("studio:request-close")
			}
		})
	}
	app.Event.OnApplicationEvent(events.Common.ApplicationOpenedWithFile, func(e *application.ApplicationEvent) {
		bridge.input.enqueue(e.Context().Filename())
		window.EmitEvent("verso:incoming")
	})
	if phone {
		bridge.input.inbox = dir
		bridge.output.Choose = native.ShareFolder(dir)
		bridge.output.Share = shareFile
	} else {
		bridge.output.Choose = func(name string) (string, error) {
			return app.Dialog.SaveFile().SetFilename(name).AddFilter("Export", "*"+filepath.Ext(name)).AttachToWindow(window).PromptForSingleSelection()
		}
	}
	logs.Record(telemetry.Ready)
	if err := app.Run(); err != nil {
		logs.Record(telemetry.RunFailed)
		shutdown()
		logs.Close()
		return err
	}
	return nil
}

// OwnerWorkspace is empty in ordinary builds. No environment variable,
// imported file or user-editable organisation label can grant this capability.
func (b *Bridge) OwnerWorkspace() string { return ownerWorkspaceID }
