//go:build !server

package host

import (
	"os"
	"path/filepath"
	"testing"
)

func TestExportDestinationFailureAndRetry(t *testing.T) {
	dir := t.TempDir()
	var bridge Bridge
	// A missing directory fails even with elevated test privileges.
	target := filepath.Join(dir, "private", "copy.verso")
	bridge.output.Choose = func(string) (string, error) { return target, nil }
	if ok, err := bridge.Begin("copy.verso", 1); ok || err == nil || err.Error() != "VERSO_EXPORT_DESTINATION" {
		t.Fatalf("unexpected open result %v, %v", ok, err)
	}
	target = filepath.Join(dir, "copy.verso")
	if err := os.Mkdir(target, 0700); err != nil {
		t.Fatal(err)
	}
	write := func() (string, error) {
		if ok, err := bridge.Begin("copy.verso", 1); !ok || err != nil {
			t.Fatalf("retry failed %v, %v", ok, err)
		}
		if err := bridge.Append(0, "YQ=="); err != nil {
			t.Fatal(err)
		}
		return bridge.Finish()
	}
	if result, err := write(); result != "" || err == nil || err.Error() != "VERSO_EXPORT_DESTINATION" {
		t.Fatalf("unexpected rename result %q, %v", result, err)
	}
	bridge.Abort()
	target = filepath.Join(dir, "recovered.verso")
	if result, err := write(); result != "saved" || err != nil {
		t.Fatalf("unexpected recovery %q, %v", result, err)
	}
	if data, err := os.ReadFile(target); err != nil || string(data) != "a" {
		t.Fatalf("invalid saved bytes %q, %v", data, err)
	}
}
