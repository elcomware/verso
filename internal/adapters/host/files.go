//go:build !server

package host

import (
	"encoding/base64"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/elcomware/verso/internal/adapters/native"
)

// No method accepts a path from JavaScript. Only an OS event, startup
// argument or a successful user picker can supply a source.
type incoming struct {
	sync.Mutex
	choose  func() (string, error)
	inbox   string
	pending string
	file    *os.File
}

func nativeName(path string) bool {
	ext := strings.ToLower(filepath.Ext(path))
	return ext == native.ProjectExtension || ext == native.PackExtension
}
func (in *incoming) enqueue(path string) {
	if !nativeName(path) {
		return
	}
	in.Lock()
	defer in.Unlock()
	in.pending = path
}
func (in *incoming) close() {
	if in.file != nil {
		in.file.Close()
		in.file = nil
	}
}
func (b *Bridge) IncomingFile(pick bool) (string, error) {
	in := &b.input
	var path string
	var err error
	if pick && in.choose != nil {
		path, err = in.choose()
		if err != nil || path == "" {
			return "", err
		}
	}
	in.Lock()
	defer in.Unlock()
	if !pick && in.inbox != "" {
		for _, suffix := range []string{native.ProjectExtension, native.PackExtension} {
			name := filepath.Join(in.inbox, "verso-incoming"+suffix)
			if _, err := os.Lstat(name); err == nil {
				path = name
				break
			}
		}
	} else if !pick {
		path = in.pending
		in.pending = ""
	}
	if path == "" {
		return "", nil
	}
	if !nativeName(path) {
		return "", errors.New("choose a .verso or .versopack")
	}
	stat, err := os.Lstat(path)
	if err != nil || !stat.Mode().IsRegular() || stat.Size() < 22 || stat.Size() > 256<<20 {
		return "", errors.New("invalid Verso file")
	}
	in.close()
	in.file, err = os.Open(path)
	if err != nil {
		return "", errors.New("cannot open Verso file")
	}
	if !pick && in.inbox != "" {
		os.Remove(path)
	} // private staging copy, never the provider original
	return filepath.Base(path), nil
}
func (b *Bridge) IncomingChunk() (string, error) {
	in := &b.input
	in.Lock()
	defer in.Unlock()
	if in.file == nil {
		return "", errors.New("no open file")
	}
	data := make([]byte, 360*1024)
	n, err := in.file.Read(data)
	if err != nil {
		in.close()
		if err != io.EOF {
			return "", errors.New("cannot read Verso file")
		}
	}
	return base64.StdEncoding.EncodeToString(data[:n]), nil
}
