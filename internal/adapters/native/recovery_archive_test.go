package native

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"os"
	"path/filepath"
	"testing"
)

// The native adapter owns the atomic local ZIP handoff. Member validation
// and selected-scope authorization occur before calling it in the client.
func TestSelectedRecoveryZipHandoff(t *testing.T) {
	var data bytes.Buffer
	archive := zip.NewWriter(&data)
	member, err := archive.Create("manifest.json")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := member.Write([]byte(`{"format":"verso.recovery-archive","restoreSupported":false}`)); err != nil {
		t.Fatal(err)
	}
	if err := archive.Close(); err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	target := filepath.Join(dir, "selected.zip")
	if err := os.WriteFile(target, []byte("prior"), 0600); err != nil {
		t.Fatal(err)
	}
	out := Exporter{Choose: func(string) (string, error) { return target, nil }}
	start := func() {
		t.Helper()
		if ok, err := out.Begin("selected.zip", int64(data.Len())); !ok || err != nil {
			t.Fatalf("begin: %v", err)
		}
		if err := out.Append(0, base64.StdEncoding.EncodeToString(data.Bytes())); err != nil {
			t.Fatal(err)
		}
	}
	check := func(expected []byte) {
		t.Helper()
		got, err := os.ReadFile(target)
		if err != nil || !bytes.Equal(got, expected) {
			t.Fatalf("unexpected target content: %v", err)
		}
		files, err := os.ReadDir(dir)
		if err != nil || len(files) != 1 {
			t.Fatalf("staging files remain: %v %v", files, err)
		}
	}
	start()
	out.Abort()
	check([]byte("prior"))
	start()
	if status, err := out.Finish(); status != "saved" || err != nil {
		t.Fatalf("finish: %q %v", status, err)
	}
	check(data.Bytes())
}
