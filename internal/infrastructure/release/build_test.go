package release

import (
	"errors"
	"io/fs"
	"testing"
	"testing/fstest"

	"github.com/elcomware/verso/internal/domain/plans"
)

func TestReadBuild(t *testing.T) {
	if b, err := ReadBuild(fstest.MapFS{}); err != nil || b != nil {
		t.Fatalf("missing manifest produced %v, %v", b, err)
	}
	files := fstest.MapFS{"plan-access.json": &fstest.MapFile{Data: []byte(`{"agent":["max"],"books":[]}`)}}
	b, err := ReadBuild(files)
	if err != nil || !b.Allows(plans.Max, "agent") || b.Allows(plans.Mini, "agent") || b.Allows(plans.Ultimate, "books") {
		t.Fatal(b, err)
	}
	for _, raw := range []string{"", `{"agent":[],"agent":["free"]}`, `{"agent":["unknown"]}`} {
		files["plan-access.json"].Data = []byte(raw)
		if _, err := ReadBuild(files); err == nil {
			t.Errorf("accepted malformed manifest %q", raw)
		}
	}
}

type unreadableBuild struct{}

func (unreadableBuild) Open(string) (fs.File, error) { return nil, fs.ErrPermission }

func TestReadBuildPreservesFilesystemErrors(t *testing.T) {
	if _, err := ReadBuild(unreadableBuild{}); !errors.Is(err, fs.ErrPermission) {
		t.Fatalf("expected permission error, got %v", err)
	}
}
