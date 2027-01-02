package accountbridge

import (
	"bytes"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"strings"

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

const organisationsPrefix = "/api/account/organisations"

func (a *workspace) workspaceID() string {
	if a.organisation != nil {
		return a.organisation.ID
	}
	return a.AccountID
}
func (a *workspace) offline() projectsync.Workspace {
	w := syncservice.Offline(a.workspaceID(), a.role)
	if a.organisation != nil {
		info := *a.organisation
		info.Role = a.role
		w.Organisation = &info
	}
	return w
}
func (r remote) scoped(org *projectsync.Organisation) remote {
	if org != nil {
		r.origin += "/organisations/" + org.ID
	}
	return r
}
func (b *bridge) accountRemote() remote { return b.remote.scoped(b.active.organisation) }

// The session remains bound to the person. Only a validated, current grant
// may select a different database and rotate the installation generation.
func (b *bridge) organisations(w http.ResponseWriter, r *http.Request) {
	a := b.active
	if !a.session.valid() || a.rejected {
		fail(w, 401)
		return
	}
	if r.URL.RawPath != "" || r.URL.RawQuery != "" || r.URL.ForceQuery {
		fail(w, 400)
		return
	}
	path := strings.TrimPrefix(r.URL.Path, organisationsPrefix)
	var payload []byte
	if r.Method == http.MethodPost {
		kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 4096))
		if kind != "application/json" || err != nil || !json.Valid(data) {
			fail(w, 400)
			return
		}
		switch path {
		case "/switch":
			var v map[string]string
			if json.Unmarshal(data, &v) != nil || len(v) != 1 || !validID.MatchString(v["id"]) {
				fail(w, 400)
				return
			}
			id := v["id"]
			var org *projectsync.Organisation
			if id != a.AccountID {
				org = &projectsync.Organisation{ID: id}
			}
			next, code := b.remote.scoped(org).status(r.Context(), a.session, "me", nil)
			if code != 200 {
				fail(w, code)
				return
			}
			grant := next.Workspace
			if grant.ID != id || grant.Role == "revoked" || org != nil && (grant.Organisation == nil || grant.Organisation.ID != id || grant.Organisation.Pending || grant.Organisation.Role != grant.Role) || org == nil && grant.Organisation != nil {
				fail(w, 403)
				return
			}
			if id != a.workspaceID() {
				if err := b.switchWorkspace(a.session, grant.Organisation, grant.Role); err != nil {
					fail(w, 500)
					return
				}
			}
			b.report(w, next, "")
			return
		case "/create", "/update", "/invite", "/role", "/remove", "/renew", "/accept", "/decline":
			payload = data
		default:
			http.NotFound(w, r)
			return
		}
	} else if r.Method != http.MethodGet || path != "" && (!strings.HasPrefix(path, "/members/") || !validID.MatchString(strings.TrimPrefix(path, "/members/"))) {
		http.NotFound(w, r)
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), r.Method, b.remote.origin+"/v1/organisations"+path, bytes.NewReader(payload))
	if err != nil {
		fail(w, 503)
		return
	}
	req.Header.Set("Authorization", "Bearer "+a.Token)
	req.Header.Set("Content-Type", "application/json")
	res, err := b.remote.client.Do(req)
	if err != nil {
		fail(w, 503)
		return
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		switch res.StatusCode {
		case 400, 401, 403, 409, 429:
			fail(w, res.StatusCode)
		default:
			fail(w, 503)
		}
		return
	}
	var dir projectsync.Directory
	if json.NewDecoder(io.LimitReader(res.Body, 512<<10)).Decode(&dir) != nil || dir.Organisations == nil {
		fail(w, 503)
		return
	}
	reply(w, 200, dir)
}
