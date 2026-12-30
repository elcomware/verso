package host

import (
	"os"
	"path/filepath"
	"testing"
)

func TestPrivateLibraryLayout(t *testing.T) {
	dir := t.TempDir()
	for _, name := range []string{"studio.db", "voices/model"} {
		path := filepath.Join(dir, name)
		if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte("existing"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	for range 2 {
		if err := prepareLibrary(dir); err != nil {
			t.Fatal(err)
		}
	}
	for _, name := range []string{"studio.db", "voices/model"} {
		if data, err := os.ReadFile(filepath.Join(dir, name)); err != nil || string(data) != "existing" {
			t.Fatal(name, err)
		}
	}
	for _, name := range []string{"blobs", "derived", "cache", "imported", "generated", "downloaded", "packs", "backups", "projects"} {
		if info, err := os.Stat(filepath.Join(dir, "library", name)); err != nil || !info.IsDir() {
			t.Fatal(name, err)
		}
	}
	other := t.TempDir()
	if err := os.Symlink(other, filepath.Join(other, "library")); err == nil && prepareLibrary(other) == nil {
		t.Fatal("accepted linked library")
	}
}
