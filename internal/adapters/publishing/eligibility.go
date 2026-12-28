package publishing

import (
	"bytes"
	"encoding/json"
	"io"
	"os"
	"path/filepath"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

// The operator keeps this evidence file outside the project. Read it on each
// decision so removal, scope changes and expiry need no worker restart.
func hostGrant(channel, account string) core.Grant {
	path := os.Getenv("STUDIO_PUBLISH_GRANTS_FILE")
	if !filepath.IsAbs(path) {
		return core.Grant{}
	}
	f, err := os.Open(path)
	if err != nil {
		return core.Grant{}
	}
	defer f.Close()
	const limit = 64 << 10
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() > limit {
		return core.Grant{}
	}
	data, err := io.ReadAll(io.LimitReader(f, limit+1))
	if err != nil || len(data) > limit {
		return core.Grant{}
	}
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	var grants []core.Grant
	if dec.Decode(&grants) != nil || dec.Decode(new(any)) != io.EOF {
		return core.Grant{}
	}
	var match core.Grant
	for _, g := range grants {
		if g.Channel == channel && g.Account == account {
			if match.Channel != "" {
				return core.Grant{}
			}
			match = g
		}
	}
	return match
}
