package release

import (
	"errors"
	"io/fs"

	"github.com/elcomware/verso/internal/domain/plans"
)

// ReadBuild loads the release ceiling. Only a missing file permits the legacy
// default used by clients that predate plan-access.json.
func ReadBuild(root fs.FS) (plans.Build, error) {
	data, err := fs.ReadFile(root, "plan-access.json")
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return plans.ParseBuild(data)
}
