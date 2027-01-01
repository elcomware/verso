//go:build !server && !android && !ios

package host

import (
	"context"
	"errors"
	"path/filepath"
	"slices"
	"strings"
	"sync"

	"github.com/elcomware/verso/internal/adapters/ffmpeg"
	"github.com/wailsapp/wails/v3/pkg/application"
)

var localConversion sync.Mutex

func (b *Bridge) LocalConversionTargets(ctx context.Context) []string {
	return ffmpeg.ConversionTargets(ctx)
}

// This utility accesses only files explicitly selected by the OS picker, not
// workspace storage. Neither source nor destination comes from JavaScript.
func (b *Bridge) ConvertLocalMedia(ctx context.Context, target, quality string) (ffmpeg.ConversionReceipt, error) {
	var empty ffmpeg.ConversionReceipt
	if !slices.Contains(ffmpeg.ConversionTargets(ctx), target) {
		return empty, errors.New("unsupported local conversion target")
	}
	if !localConversion.TryLock() {
		return empty, errors.New("a local conversion is already active")
	}
	defer localConversion.Unlock()
	app := application.Get()
	if app == nil {
		return empty, errors.New("desktop dialogs unavailable")
	}
	window := app.Window.Current()
	source, err := app.Dialog.OpenFile().SetTitle("Choose a local audio or video file · Choisir un fichier audio ou vidéo").CanChooseFiles(true).
		AddFilter("Audio / video", "*.wav;*.mp3;*.m4a;*.flac;*.ogg;*.opus;*.mp4;*.mov;*.webm;*.mkv").AttachToWindow(window).PromptForSingleSelection()
	if err != nil {
		return empty, errors.New("could not open file picker")
	}
	if source == "" {
		return empty, nil
	}
	name := strings.TrimSuffix(filepath.Base(source), filepath.Ext(source)) + "-converted." + target
	destination, err := app.Dialog.SaveFile().SetFilename(name).AddFilter(strings.ToUpper(target), "*."+target).AttachToWindow(window).PromptForSingleSelection()
	if err != nil {
		return empty, errors.New("could not open output picker")
	}
	if destination == "" {
		return empty, nil
	}
	return ffmpeg.ConvertLocal(ctx, source, destination, target, quality)
}
