package host

import (
	"fmt"
	"os"
	"path/filepath"
)

// Additive layout only. The database, voice downloads and legacy media retain
// their existing paths. Never follow a link into another account's library.
func prepareLibrary(workspace string) error {
	root := filepath.Join(workspace, "library")
	for _, name := range []string{"", "blobs", "derived", "cache", "imported", "generated", "downloaded", "packs", "projects", "backups"} {
		path := filepath.Join(root, name)
		if err := os.Mkdir(path, 0700); err != nil && !os.IsExist(err) {
			return err
		}
		info, err := os.Lstat(path)
		if err != nil {
			return err
		}
		if !info.IsDir() {
			return fmt.Errorf("invalid library directory: %s", name)
		}
	}
	return nil
}
