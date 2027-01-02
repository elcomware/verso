package host

import (
	"encoding/json"
	"github.com/elcomware/verso/internal/adapters/native"
	"os"
	"path/filepath"
	"testing"
)

func TestWorkspaceVolume(t *testing.T) {
	root := t.TempDir()
	h, close, err := fixtureHost().studioHandler(root)
	if err != nil {
		t.Fatal(err)
	}
	defer close()
	get := func() native.Reply {
		t.Helper()
		res, err := native.Dispatch(t.Context(), h, "GET", "/api/device-library", "", nil)
		if err != nil {
			t.Fatal(err)
		}
		return res
	}
	if deviceName == "Web" || mobile {
		if res := get(); res.Status != 404 {
			t.Fatalf("volume visible to non-desktop workspace: %d", res.Status)
		}
		return
	}
	type disk struct {
		Folder                   string
		Projects, Free, Capacity int64
		Files                    struct {
			Database, Cache, Total int64
			Complete               bool
		}
	}
	usage := func() disk {
		t.Helper()
		res := get()
		var value disk
		if res.Status != 200 || json.Unmarshal([]byte(res.Body), &value) != nil || value.Free <= 0 || value.Capacity < value.Free || value.Folder != root {
			t.Fatalf("invalid desktop usage (%d): %s", res.Status, res.Body)
		}
		return value
	}
	before := usage()
	const draft = `{"schema":1,"id":"volume","name":"Design","locale":"en","format":"square","pages":[{"id":"p","zoom":100,"size":60,"align":"left","accent":"gold","duration":1,"logo":"mark"}]}`
	res, err := native.Dispatch(t.Context(), h, "PUT", "/api/projects/volume", draft, map[string]string{"content-type": "application/json"})
	if err != nil || res.Status != 200 {
		t.Fatal(res.Status, err)
	}
	if before.Files.Database <= 0 || !before.Files.Complete {
		t.Fatalf("actual database file bytes missing: %+v", before.Files)
	}
	if err := os.WriteFile(filepath.Join(root, "library", "cache", "diagnostic"), make([]byte, 4096), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(root, "clients", "other"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "clients", "other", "private"), make([]byte, 50000), 0600); err != nil {
		t.Fatal(err)
	}
	after := usage()
	if proof := os.Getenv("STUDIO_NATIVE_STORAGE_PROOF"); proof != "" {
		if err := os.WriteFile(proof, []byte(get().Body), 0600); err != nil {
			t.Fatal(err)
		}
	}
	if !after.Files.Complete || after.Files.Cache-before.Files.Cache != 4096 || after.Files.Total < after.Files.Database+after.Files.Cache {
		t.Fatalf("incorrect actual file measurement: before %+v after %+v", before.Files, after.Files)
	}
	if after.Projects <= before.Projects {
		t.Fatal("missing stored project")
	}
}
