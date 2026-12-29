package host

import (
	"io/fs"
	"os"

	"github.com/elcomware/verso/internal/bootstrap"
)

// Keep the same asset paths as the executable without embedding a second
// copy of the build in every host test binary.
var bundle = os.DirFS("../../..").(fs.ReadFileFS)

func fixtureHost() runtimeHost {
	deps, err := bootstrap.Compose(bundle, "")
	if err != nil {
		panic(err)
	}
	return runtimeHost{deps}
}
