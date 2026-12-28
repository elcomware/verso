package host

import (
	"os"
	"path/filepath"
)

// New installs use Verso names. Older installs must open the same workspace
// in place, without moving a live database or separating its media and keys.
// An inaccessible path remains an error at open time, never a fresh profile.
func profileDir(configDir string, web bool) string {
	suffix := ""
	if web {
		suffix = "Web"
	}
	root := filepath.Join(configDir, "Elcomware")
	current := filepath.Join(root, "Verso"+suffix)
	original := filepath.Join(root, "SocialStudio"+suffix)
	if _, err := os.Lstat(current); os.IsNotExist(err) {
		if _, err := os.Lstat(original); !os.IsNotExist(err) {
			return original
		}
	}
	return current
}
