package host

import (
	"encoding/json"
	"github.com/elcomware/verso/internal/adapters/native"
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
		Folder         string
		Projects, Free int64
	}
	usage := func() disk {
		t.Helper()
		res := get()
		var value disk
		if res.Status != 200 || json.Unmarshal([]byte(res.Body), &value) != nil || value.Free <= 0 || value.Folder != root {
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
	if usage().Projects <= before.Projects {
		t.Fatal("missing stored project")
	}
}
