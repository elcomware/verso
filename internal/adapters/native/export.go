package native

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// Destination is supplied by the platform, never by the untrusted web layer.
type Destination func(filename string) (path string, err error)
type Notify func(path string, mime string) error

type Exporter struct {
	saved             savedVideo
	Choose            Destination
	Share             Notify
	mu                sync.Mutex
	temp              *os.File
	video             *videoJob
	target            string
	expected, written int64
}

const (
	ProjectExtension = ".verso"
	PackExtension    = ".versopack"
	ProjectMIME      = "application/vnd.verso.project+zip"
	PackMIME         = "application/vnd.verso.pack+zip"
)

var formats = map[string]string{
	".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
	".pdf": "application/pdf", ".epub": "application/epub+zip", ".zip": "application/zip", ".json": "application/json",
	".html": "text/html", ".md": "text/markdown",
	PackExtension: PackMIME, ProjectExtension: ProjectMIME, ".txt": "text/plain", ".webm": "video/webm",
	".mp4": "video/mp4", ".ics": "text/calendar", ".srt": "application/x-subrip", ".vtt": "text/vtt", ".gif": "image/gif",
	".mov": "video/quicktime", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav",
	".aac": "audio/aac", ".ogg": "audio/ogg", ".flac": "audio/flac",
}

// The desktop encoder and chunked exports share the same picker rules.
func (e *Exporter) destination(name string) (string, error) {
	if e.Choose == nil || !filepath.IsLocal(name) || len(name) > 240 || strings.ContainsAny(name, "/\\:\x00\n\r") || formats[strings.ToLower(filepath.Ext(name))] == "" {
		return "", errors.New("invalid export filename or format")
	}
	target, err := e.Choose(name)
	if errors.Is(err, context.Canceled) {
		return "", nil
	}
	if err != nil || target == "" {
		return "", err
	}
	if ext := filepath.Ext(target); ext == "" {
		target += filepath.Ext(name)
		// The picker did not confirm overwriting this new, suffixed path.
		if _, err := os.Lstat(target); err == nil {
			return "", fmt.Errorf("choose the existing %s file to replace it", filepath.Ext(name))
		} else if !os.IsNotExist(err) {
			return "", err
		}
	} else if !strings.EqualFold(ext, filepath.Ext(name)) {
		return "", fmt.Errorf("keep the %s extension", filepath.Ext(name))
	}
	return target, nil
}

func (e *Exporter) Begin(name string, size int64) (bool, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.temp != nil || e.video != nil {
		return false, errors.New("another export is running")
	}
	if size <= 0 || size > 2<<30 {
		return false, errors.New("export must be non-empty and no larger than 2 GiB")
	}
	target, err := e.destination(name)
	if err != nil || target == "" {
		return false, err
	}
	f, err := os.CreateTemp(filepath.Dir(target), ".studio-*")
	if err != nil {
		return false, err
	}
	e.temp, e.target, e.expected, e.written = f, target, size, 0
	return true, nil
}

func (e *Exporter) Append(offset int64, data string) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.temp == nil || e.written != offset || len(data) > 512<<10 {
		return errors.New("invalid export chunk or offset")
	}
	b, err := base64.StdEncoding.DecodeString(data)
	if err != nil || len(b) == 0 || e.written+int64(len(b)) > e.expected {
		return errors.New("invalid export bytes")
	}
	n, err := e.temp.Write(b)
	e.written += int64(n)
	return err
}

func (e *Exporter) Finish() (string, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.temp == nil || e.written != e.expected {
		return "", errors.New("export is incomplete")
	}
	if err := e.temp.Sync(); err != nil {
		return "", err
	}
	if err := e.temp.Close(); err != nil {
		return "", err
	}
	if err := os.Rename(e.temp.Name(), e.target); err != nil {
		return "", err
	}
	e.temp = nil
	if e.Share != nil {
		if err := e.Share(e.target, formats[strings.ToLower(filepath.Ext(e.target))]); err != nil {
			// Share uses an isolated staging path. A dismissed chooser or a
			// refused transfer has no recipient that needs the temporary file.
			if removeErr := os.Remove(e.target); removeErr != nil && !os.IsNotExist(removeErr) {
				return "", errors.New("unable to remove the temporary export")
			}
			if errors.Is(err, context.Canceled) {
				return "cancelled", nil
			}
			return "", err
		}
		return "shared", nil
	}
	e.rememberVideo(e.target)
	return "saved", nil
}

func (e *Exporter) Abort() {
	e.AbortVideo()
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.temp != nil {
		e.temp.Close()
		os.Remove(e.temp.Name())
		e.temp = nil
	}
}

// ShareFolder retains files briefly so other applications can finish reading
// after the share sheet closes. A unique directory prevents colliding names.
func ShareFolder(root string) Destination {
	dir := filepath.Join(root, "exports")
	clean := func() {
		files, _ := os.ReadDir(dir)
		for _, f := range files {
			if !f.IsDir() || !strings.HasPrefix(f.Name(), "handoff-") {
				continue
			}
			if info, err := f.Info(); err == nil && time.Since(info.ModTime()) > 24*time.Hour {
				os.RemoveAll(filepath.Join(dir, f.Name()))
			}
		}
	}
	clean()
	return func(name string) (string, error) {
		if err := os.MkdirAll(dir, 0700); err != nil {
			return "", err
		}
		clean()
		folder, err := os.MkdirTemp(dir, "handoff-")
		if err != nil {
			return "", err
		}
		return filepath.Join(folder, name), nil
	}
}
