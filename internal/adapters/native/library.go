package native

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"sync"
	"time"
)

// The frontend holds an opaque directory ID. Only the OS chooser supplies a
// path, and the mapping is private to the active workspace. All media and
// pack blobs are immutable and addressed by their verified content digest.
type library struct {
	sync.Mutex
	root    string
	db      *sql.DB
	pick    func() (string, error)
	pending string
	parent  string
	partial os.FileInfo
	writing string
}

func NewLibrary(root string, db *sql.DB, pick func() (string, error)) http.Handler {
	return &library{root: root, db: db, pick: pick}
}

type change struct {
	Op     string
	ID     string
	Digest string
	Total  int64
	Offset int64
	Data   []byte
}

var folderID = regexp.MustCompile("^[A-Z2-7]{26}$")
var assetID = regexp.MustCompile("^[0-9a-f]{64}$")
var invalid = errors.New("invalid library operation")

const maxChunk = 384 << 10
const maxAsset = 512 << 20

func (l *library) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	l.Lock()
	defer l.Unlock()
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	result, err := l.execute(r)
	if err != nil {
		// Never log the selected path or embed an OS error in an API response.
		w.WriteHeader(http.StatusConflict)
		result = map[string]bool{"unavailable": true}
	}
	_ = json.NewEncoder(w).Encode(result)
}
func (l *library) execute(r *http.Request) (any, error) {
	if r.Method == http.MethodGet {
		q := r.URL.Query()
		if q.Has("id") {
			if q.Get("check") == "1" {
				dir, err := l.open(q.Get("id"))
				if err != nil {
					return nil, err
				}
				return true, dir.Close()
			}
			offset, err := strconv.ParseInt(q.Get("offset"), 10, 64)
			if err != nil || offset < 0 {
				return nil, invalid
			}
			return l.read(q.Get("id"), q.Get("digest"), offset)
		}
		// Show logical project size and the device's actual volume capacity.
		var bytes int64
		if err := l.db.QueryRowContext(r.Context(), `SELECT
            COALESCE((SELECT sum(length(document)) FROM projects),0)+
            COALESCE((SELECT sum(length(document)) FROM project_history),0)`).Scan(&bytes); err != nil {
			return nil, err
		}
		volume, err := volumeAt(l.root)
		if err != nil {
			return nil, err
		}
		scan, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		files, err := workspaceFileUsage(scan, l.root, 100000)
		if err != nil {
			files.Complete = false
		}
		return map[string]any{"folder": l.root, "projects": bytes, "free": volume.Available, "capacity": volume.Capacity, "files": files}, nil
	}
	var c change
	if r.Method != http.MethodPut || json.NewDecoder(io.LimitReader(r.Body, 600<<10)).Decode(&c) != nil {
		return nil, invalid
	}
	switch c.Op {
	case "choose":
		l.pending, l.parent = "", ""
		parent, err := l.pick()
		if err != nil {
			return nil, err
		}
		if parent == "" {
			return map[string]bool{"cancel": true}, nil
		}
		if !filepath.IsAbs(parent) {
			return nil, invalid
		}
		parent, err = filepath.EvalSymlinks(parent)
		if err != nil {
			return nil, err
		}
		volume, err := volumeAt(parent)
		if err != nil {
			return nil, err
		}
		l.pending, l.parent = rand.Text(), parent
		return map[string]any{"id": l.pending, "name": parent, "free": volume.Available, "capacity": volume.Capacity}, nil
	case "create":
		if l.pending == "" || l.pending != c.ID || c.Total < 0 {
			return nil, invalid
		}
		parent := l.parent
		l.pending, l.parent = "", ""
		resolved, err := filepath.EvalSymlinks(parent)
		if err != nil || resolved != parent {
			return nil, invalid
		}
		if free, err := spaceAt(parent); err != nil || free < c.Total {
			return nil, invalid
		}
		name := filepath.Join(parent, "Verso-"+c.ID)
		if err := os.Mkdir(name, 0700); err != nil {
			return nil, err
		}
		marker, err := os.OpenFile(l.marker(c.ID), os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err != nil {
			return nil, err
		}
		_, err = marker.WriteString(parent)
		if closeErr := marker.Close(); err == nil {
			err = closeErr
		}
		return map[string]string{"name": name}, err
	case "write":
		return l.write(c)
	}
	return nil, invalid
}
func (l *library) marker(id string) string {
	return filepath.Join(l.root, "library", "blobs", "destination-"+id)
}
func (l *library) open(id string) (*os.Root, error) {
	if !folderID.MatchString(id) {
		return nil, invalid
	}
	info, err := os.Lstat(l.marker(id))
	if err != nil || !info.Mode().IsRegular() || info.Size() > 32768 {
		return nil, invalid
	}
	data, err := os.ReadFile(l.marker(id))
	if err != nil || !filepath.IsAbs(string(data)) {
		return nil, invalid
	}
	path := filepath.Join(string(data), "Verso-"+id)
	resolved, err := filepath.EvalSymlinks(path)
	if err != nil || resolved != path {
		return nil, invalid
	}
	return os.OpenRoot(path)
}
func (l *library) read(id, digest string, offset int64) (any, error) {
	if !assetID.MatchString(digest) {
		return nil, invalid
	}
	dir, err := l.open(id)
	if err != nil {
		return nil, err
	}
	defer dir.Close()
	info, err := dir.Lstat(digest)
	if err != nil || !info.Mode().IsRegular() || info.Size() > maxAsset || offset >= info.Size() {
		return nil, invalid
	}
	file, err := dir.Open(digest)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	chunk := make([]byte, min(info.Size()-offset, maxChunk))
	if _, err = file.ReadAt(chunk, offset); err != nil {
		return nil, err
	}
	return map[string]any{"data": chunk, "total": info.Size()}, nil
}
func (l *library) write(c change) (any, error) {
	end := c.Offset + int64(len(c.Data))
	if c.Offset < 0 || c.Total < 1 || c.Total > maxAsset || c.Offset >= c.Total || end > c.Total || len(c.Data) < 1 || len(c.Data) > maxChunk {
		return nil, invalid
	}
	if !assetID.MatchString(c.Digest) {
		return nil, invalid
	}
	dir, err := l.open(c.ID)
	if err != nil {
		return nil, err
	}
	defer dir.Close()
	// Existing immutable files are never overwritten. The client performs
	// a full read-back before it commits the location to its own catalogue.
	if info, err := dir.Lstat(c.Digest); err == nil {
		if !info.Mode().IsRegular() || info.Size() != c.Total {
			return nil, invalid
		}
		return c.Total, nil
	} else if !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	temp := ".partial-" + c.Digest
	flags := os.O_WRONLY | os.O_APPEND
	if c.Offset == 0 {
		flags |= os.O_CREATE | os.O_EXCL
		if info, err := dir.Lstat(temp); err == nil && info.Mode().IsRegular() {
			if err = dir.Remove(temp); err != nil {
				return nil, err
			}
		}
		l.partial = nil
		l.writing = c.ID + c.Digest
	} else if l.partial == nil || l.writing != c.ID+c.Digest || l.partial.Size() != c.Offset {
		return nil, invalid
	}
	file, err := dir.OpenFile(temp, flags, 0600)
	if err != nil {
		return nil, err
	}
	if c.Offset != 0 {
		// Never append to a substituted path, even a hard link of the same size.
		current, err := file.Stat()
		if err != nil || !os.SameFile(current, l.partial) || current.Size() != c.Offset {
			file.Close()
			return nil, invalid
		}
	}
	_, err = file.Write(c.Data)
	l.partial = nil
	if err == nil && end < c.Total {
		l.partial, err = file.Stat()
	}
	if err == nil && end == c.Total {
		err = file.Sync()
	}
	if next := file.Close(); err == nil {
		err = next
	}
	if err != nil {
		return nil, err
	}
	if end == c.Total {
		if err = verifyAsset(dir, temp, c.Digest); err != nil {
			_ = dir.Remove(temp)
			return nil, err
		}
		if err = dir.Rename(temp, c.Digest); err != nil {
			return nil, err
		}
	}
	return end, nil
}
func verifyAsset(dir *os.Root, name, digest string) error {
	src, err := dir.Open(name)
	if err != nil {
		return err
	}
	defer src.Close()
	h := sha256.New()
	if _, err = io.Copy(h, src); err != nil {
		return err
	}
	if hex.EncodeToString(h.Sum(nil)) != digest {
		return fmt.Errorf("incorrect asset digest")
	}
	return nil
}
