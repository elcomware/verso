//go:build !server

package host

import (
	"path/filepath"
	"strings"
	"testing"
)

func TestOwnerWorkspace(t *testing.T) {
	root := t.TempDir()
	id := strings.Repeat("a", 32)
	dir := filepath.Join(root, "clients", id)
	if !ownerWorkspace(root, dir, id) || ownerWorkspace(root, dir, "") || ownerWorkspace(root, dir, "Elcomware") || ownerWorkspace(root, dir, strings.Repeat("b", 32)) || ownerWorkspace(root, filepath.Join(root, "other", "clients", id), id) {
		t.Fatal("workspace identity was not pinned")
	}
}
