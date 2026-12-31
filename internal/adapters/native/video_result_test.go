package native

import (
	"encoding/base64"
	"os"
	"path/filepath"
	"testing"
)

func TestVideoReceiptOnlyOpensCommittedPickerOutput(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "owner choice.mp4")
	e := &Exporter{Choose: func(string) (string, error) { return path, nil }}
	if _, err := e.TakeVideoReceipt(); err == nil {
		t.Fatal("unexpected receipt before saving")
	}
	save := func() VideoReceipt {
		t.Helper()
		if ok, err := e.Begin("suggested.mp4", 8); err != nil || !ok {
			t.Fatal(ok, err)
		}
		if err := e.Append(0, base64.StdEncoding.EncodeToString([]byte("1234ftyp"))); err != nil {
			t.Fatal(err)
		}
		if _, err := e.TakeVideoReceipt(); err == nil {
			t.Fatal("receipt before Finish")
		}
		if _, err := e.Finish(); err != nil {
			t.Fatal(err)
		}
		result, err := e.TakeVideoReceipt()
		if err != nil || result.Name != "owner choice.mp4" || result.Size != 8 || result.ID == "" {
			t.Fatal(result, err)
		}
		return result
	}
	first := save()
	if _, err := e.TakeVideoReceipt(); err == nil {
		t.Fatal("receipt replay")
	}
	if _, err := e.VideoDestination(path, false); err == nil {
		t.Fatal("accepted caller path")
	}
	if got, err := e.VideoDestination(first.ID, false); err != nil || got != path {
		t.Fatal(got, err)
	}
	if got, err := e.VideoDestination(first.ID, true); err != nil || got != dir {
		t.Fatal(got, err)
	}
	next := save()
	if _, err := e.VideoDestination(first.ID, false); err == nil {
		t.Fatal("stale receipt")
	}
	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("replaced"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := e.VideoDestination(next.ID, false); err == nil {
		t.Fatal("opened replacement")
	}
}
