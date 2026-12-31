package host

import (
	"path/filepath"
	"regexp"
)

// Set only by the owner when linking a private offline build.
var ownerWorkspaceID string
var localID = regexp.MustCompile("^[a-f0-9]{32}$")

func ownerWorkspace(root, dir, id string) bool {
	return deviceName != "Web" && root != "" && localID.MatchString(id) && filepath.Clean(dir) == filepath.Join(root, "clients", id)
}
