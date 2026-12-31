//go:build !server

package host

import (
	"bytes"
	"encoding/base64"
	"os"
	"path/filepath"
	"testing"
)

func TestIncomingVerso(t *testing.T) {
	dir := t.TempDir()
	data := bytes.Repeat([]byte("project"), 65000)
	for _, ext := range []string{".VERSO", ".versopack"} {
		path := filepath.Join(dir, "example"+ext)
		if err := os.WriteFile(path, data, 0600); err != nil {
			t.Fatal(err)
		}
		var b Bridge
		b.input.enqueue(path)
		name, err := b.IncomingFile(false)
		if err != nil || name != filepath.Base(path) {
			t.Fatalf("open %q: %v", name, err)
		}
		var out bytes.Buffer
		for {
			chunk, err := b.IncomingChunk()
			if err != nil {
				t.Fatal(err)
			}
			if chunk == "" {
				break
			}
			part, err := base64.StdEncoding.DecodeString(chunk)
			if err != nil || len(part) > 360*1024 {
				t.Fatal("invalid chunk")
			}
			out.Write(part)
		}
		if !bytes.Equal(data, out.Bytes()) {
			t.Fatal("content mismatch")
		}
		if _, err := os.Stat(path); err != nil {
			t.Fatal("modified source")
		}
		if next, _ := b.IncomingFile(false); next != "" {
			t.Fatal("replayed file")
		}
	}
	var b Bridge
	b.input.choose = func() (string, error) { return "not-a-project.zip", nil }
	if _, err := b.IncomingFile(true); err == nil {
		t.Fatal("accepted unrelated format")
	}
}

func TestIncomingRemovesOnlyStagedCopies(t *testing.T) {
	var b Bridge
	b.input.inbox = t.TempDir()
	original := filepath.Join(t.TempDir(), "original.verso")
	staged := filepath.Join(b.input.inbox, "verso-incoming.verso")
	for _, path := range []string{original, staged} {
		if err := os.WriteFile(path, make([]byte, 100), 0600); err != nil {
			t.Fatal(err)
		}
	}
	b.input.choose = func() (string, error) { return original, nil }
	defer b.input.close()
	for _, pick := range []bool{true, false} {
		if name, err := b.IncomingFile(pick); err != nil || name == "" {
			t.Fatalf("pick=%v: %q %v", pick, name, err)
		}
	}
	if _, err := os.Stat(original); err != nil {
		t.Fatal("picker source lost", err)
	}
	if _, err := os.Stat(staged); !os.IsNotExist(err) {
		t.Fatal("staged copy not consumed")
	}
}
