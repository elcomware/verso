package projectsync

import "slices"

// Organisation identifiers are issued by the account service. They are never
// taken from imported designs, workspace labels or social-network handles.
type Organisation struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Role    string `json:"role"`
	Locale  string `json:"locale"`
	Zone    string `json:"zone"`
	Pending bool   `json:"pending,omitempty"`
}
type Member struct {
	Email   string `json:"email"`
	Role    string `json:"role"`
	Pending bool   `json:"pending,omitempty"`
}
type Directory struct {
	Organisations []Organisation `json:"organisations"`
	Members       []Member       `json:"members,omitempty"`
	Created       string         `json:"created,omitempty"`
}

// Review invitations on the original personal route belong to an individual.
// An organisation does not implicitly inherit that inbox, even for an owner.
func Team(org Organisation, cloud bool) Workspace {
	w := Membership(org.ID, org.Role, cloud)
	w.Organisation = &org
	w.Actions = slices.DeleteFunc(w.Actions, func(action string) bool { return action == "reviews.read" || action == "reviews.share" })
	if org.Role == "owner" {
		w.Actions = append(w.Actions, "members.manage")
	}
	return w
}
