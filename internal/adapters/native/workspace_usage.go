package native

import (
	"context"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// File lengths, not logical database payloads, disk allocation or whole
// device storage. Unknown workspace roots and other account/client trees
// are deliberately excluded.
type workspaceFiles struct {
	Database     int64 `json:"database"`
	Library      int64 `json:"library"`
	Cache        int64 `json:"cache"`
	Recovery     int64 `json:"recovery"`
	Packs        int64 `json:"packs"`
	Exports      int64 `json:"exports"`
	Total        int64 `json:"total"`
	Files        int   `json:"files"`
	SkippedLinks int   `json:"skippedLinks"`
	Complete     bool  `json:"complete"`
}

const maxWorkspaceFileBytes = 1<<53 - 1

var errUsageBudget = errors.New("workspace measurement incomplete")

func workspaceFileUsage(ctx context.Context, dir string, limit int) (workspaceFiles, error) {
	result := workspaceFiles{Complete: true}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return result, err
	}
	defer root.Close()
	remaining := limit
	visit := func() error {
		if remaining <= 0 || ctx.Err() != nil {
			result.Complete = false
			return errUsageBudget
		}
		remaining--
		return nil
	}
	add := func(info fs.FileInfo, dest *int64) error {
		if info.Mode()&fs.ModeSymlink != 0 {
			result.SkippedLinks++
			return nil
		}
		if !info.Mode().IsRegular() {
			return nil
		}
		size := info.Size()
		if size < 0 || size > maxWorkspaceFileBytes-result.Total {
			result.Complete = false
			return errUsageBudget
		}
		*dest += size
		result.Total += size
		result.Files++
		return nil
	}
	for _, name := range []string{"studio.db", "studio.db-wal", "studio.db-shm", "studio.db-journal"} {
		if err := visit(); err != nil {
			return result, nil
		}
		info, err := root.Lstat(name)
		if errors.Is(err, fs.ErrNotExist) {
			continue
		}
		if err != nil {
			result.Complete = false
			continue
		}
		if err := add(info, &result.Database); err != nil {
			return result, nil
		}
	}
	for _, name := range []string{"library", "pack-originals", "exports"} {
		info, err := root.Lstat(name)
		if errors.Is(err, fs.ErrNotExist) {
			continue
		}
		if err != nil {
			result.Complete = false
			continue
		}
		if info.Mode()&fs.ModeSymlink != 0 {
			result.SkippedLinks++
			continue
		}
		if !info.IsDir() {
			result.Complete = false
			continue
		}
		sub, err := root.OpenRoot(name)
		if err != nil {
			result.Complete = false
			continue
		}
		actual, err := sub.Stat(".")
		if err != nil || !os.SameFile(info, actual) {
			sub.Close()
			result.Complete = false
			continue
		}
		// Read directories incrementally rather than loading an arbitrarily
		// large directory into memory before the entry budget is applied.
		var walk func(*os.Root, string, int) error
		walk = func(current *os.Root, prefix string, depth int) error {
			if depth > 64 {
				result.Complete = false
				return nil
			}
			directory, err := current.Open(".")
			if err != nil {
				result.Complete = false
				return nil
			}
			defer directory.Close()
			for {
				if remaining <= 0 || ctx.Err() != nil {
					result.Complete = false
					return errUsageBudget
				}
				n := min(remaining, 128)
				entries, readErr := directory.ReadDir(n)
				for _, entry := range entries {
					if err := visit(); err != nil {
						return err
					}
					info, err := current.Lstat(entry.Name())
					if err != nil {
						result.Complete = false
						continue
					}
					if info.Mode()&fs.ModeSymlink != 0 {
						result.SkippedLinks++
						continue
					}
					path := filepath.Join(prefix, entry.Name())
					if info.IsDir() {
						child, err := current.OpenRoot(entry.Name())
						if err != nil {
							result.Complete = false
							continue
						}
						actual, err := child.Stat(".")
						if err != nil || !os.SameFile(info, actual) {
							child.Close()
							result.Complete = false
							continue
						}
						err = walk(child, path, depth+1)
						child.Close()
						if err != nil {
							return err
						}
						continue
					}
					dest := &result.Library
					switch name {
					case "pack-originals":
						dest = &result.Packs
					case "exports":
						dest = &result.Exports
					default:
						switch strings.SplitN(filepath.ToSlash(path), "/", 2)[0] {
						case "cache", "derived":
							dest = &result.Cache
						case "backups":
							dest = &result.Recovery
						case "packs":
							dest = &result.Packs
						}
					}
					if err := add(info, dest); err != nil {
						return err
					}
				}
				if errors.Is(readErr, io.EOF) {
					return nil
				}
				if readErr != nil {
					result.Complete = false
					return nil
				}
			}
		}
		err = walk(sub, "", 0)
		sub.Close()
		if errors.Is(err, errUsageBudget) {
			return result, nil
		}
		if err != nil {
			result.Complete = false
		}
	}
	return result, nil
}
