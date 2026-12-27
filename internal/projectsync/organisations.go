package projectsync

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

// Cloud-enabled review actions address only the selected organisation's
// explicit grants. An unaccepted invitation confers no authority.
func Team(org Organisation, cloud bool) Workspace {
	if org.Pending {
		return Membership(org.ID, "revoked", false)
	}
	w := Membership(org.ID, org.Role, cloud)
	w.Organisation = &org

	if org.Role == "owner" {
		w.Actions = append(w.Actions, "members.manage")
	}
	return w
}
