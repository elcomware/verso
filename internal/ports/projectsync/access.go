package projectsync

import "slices"

// Workspace scopes one installation profile. Sharing a review never makes
// its recipient a member of the creator's workspace.
type Workspace struct {
	Organisation *Organisation `json:"organisation,omitempty"`
	// Disconnected is set by the local bridge only on a temporary outage.
	Disconnected bool     `json:"-"`
	ID           string   `json:"id"`
	Role         string   `json:"role"`
	Resources    []string `json:"resources"`
	Actions      []string `json:"actions"`
}

func (w Workspace) Allows(action string) bool { return slices.Contains(w.Actions, action) }
