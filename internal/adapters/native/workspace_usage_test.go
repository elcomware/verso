package native

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestWorkspaceFileInventoryExcludesOtherClientsAndLinks(t *testing.T) {
	root := t.TempDir()
	outside := t.TempDir()
	write := func(base, name string, n int) {
		t.Helper()
		path := filepath.Join(base, name)
		if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, make([]byte, n), 0600); err != nil {
			t.Fatal(err)
		}
	}
	write(root, "studio.db", 1000)
	write(root, "studio.db-wal", 120)
	write(root, "studio.db-shm", 40)
	write(root, "library/cache/preview", 20)
	write(root, "library/derived/thumbnail", 15)
	write(root, "library/blobs/original", 200)
	write(root, "library/imported/another", 10)
	write(root, "library/backups/save.verso", 70)
	write(root, "library/projects/local", 30)
	write(root, "library/packs/catalog", 80)
	write(root, "pack-originals/asset", 60)
	write(root, "exports/handoff/file", 50)
	write(root, "clients/other/studio.db", 9000)
	write(root, "accounts/other/secret", 9000)
	write(outside, "outside.dat", 7000)
	if err := os.Symlink(outside, filepath.Join(root, "library", "external")); err != nil {
		t.Logf("Symlinks unavailable: %v", err)
	}
	result, err := workspaceFileUsage(context.Background(), root, 1000)
	if err != nil {
		t.Fatal(err)
	}
	if !result.Complete || result.Database != 1160 || result.Cache != 35 || result.Library != 240 || result.Recovery != 70 || result.Packs != 140 || result.Exports != 50 || result.Total != 1695 {
		t.Fatalf("incorrect/disallowed measurement: %+v", result)
	}
}
func TestWorkspaceFileInventoryBudgetAndCancelledRequestAreExplicit(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "studio.db"), []byte("fixture"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(root, "library"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "library", "file"), []byte("larger"), 0600); err != nil {
		t.Fatal(err)
	}
	result, err := workspaceFileUsage(context.Background(), root, 1)
	if err != nil || result.Complete {
		t.Fatalf("budget must label incomplete measurement: %+v %v", result, err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	result, err = workspaceFileUsage(ctx, root, 100)
	if err != nil || result.Complete {
		t.Fatalf("cancelled scan must label incomplete measurement: %+v %v", result, err)
	}
}

func TestWorkspaceFileInventoryRejectsLinkedRootDirectory(t *testing.T) {
	root, outside := t.TempDir(), t.TempDir()
	if err := os.WriteFile(filepath.Join(outside, "outside"), make([]byte, 4096), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(root, "library")); err != nil {
		t.Skip("symlink not available")
	}
	usage, err := workspaceFileUsage(context.Background(), root, 100)
	if err != nil || usage.Total != 0 || usage.SkippedLinks != 1 {
		t.Fatalf("linked root counted: %+v %v", usage, err)
	}
}
