package native

import (
	"crypto/rand"
	"errors"
	"os"
	"path/filepath"
	"strings"
)

// VideoReceipt keeps picker paths inside the host. Only the current completed
// MP4 can be opened, never an arbitrary path supplied by a webview.
type VideoReceipt struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Size int64  `json:"size"`
}
type savedVideo struct {
	path    string
	info    os.FileInfo
	id      string
	pending bool
}

var errVideoUnavailable = errors.New("the exported video is no longer available")

// Called with e.mu held, only after the final rename.
func (e *Exporter) rememberVideo(path string) {
	if e.Share != nil || !strings.EqualFold(filepath.Ext(path), ".mp4") {
		return
	}
	e.saved = savedVideo{}
	info, err := os.Lstat(path)
	if err == nil && filepath.IsAbs(path) && info.Mode().IsRegular() && info.Size() > 0 {
		e.saved = savedVideo{path, info, rand.Text(), true}
	}
}
func (v savedVideo) unchanged() bool {
	if v.info == nil {
		return false
	}
	live, err := os.Lstat(v.path)
	return err == nil && live.Mode().IsRegular() && os.SameFile(live, v.info) && v.info.Size() == live.Size() && v.info.ModTime().Equal(live.ModTime())
}
func (e *Exporter) TakeVideoReceipt() (VideoReceipt, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	v := e.saved
	e.saved.pending = false
	if !v.pending || !v.unchanged() {
		return VideoReceipt{}, errVideoUnavailable
	}
	return VideoReceipt{v.id, filepath.Base(v.path), v.info.Size()}, nil
}
func (e *Exporter) VideoDestination(id string, folder bool) (string, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	v := e.saved
	if v.pending || v.id != id || !v.unchanged() {
		return "", errVideoUnavailable
	}
	if folder {
		return filepath.Dir(v.path), nil
	}
	return v.path, nil
}
