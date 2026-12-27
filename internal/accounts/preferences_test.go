package accounts

import (
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/preferences"
	"github.com/elcomware/social-studio/internal/projectsync"
)

func TestPersonalAndOrganisationPreferences(t *testing.T) {
	f := setup(t)
	f.s.projectSync = false
	a := f.login(f.owner, "desktop")
	b := f.login(f.owner, "phone")
	member := f.login("member@example.org", "browser")
	call := func(person status, method, path, data string, code int) []byte {
		t.Helper()
		r := httptest.NewRequest(method, path, strings.NewReader(data))
		r.Header.Set("Content-Type", "application/json")
		if person.Token != "" {
			r.Header.Set("Authorization", "Bearer "+person.Token)
		}
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, r)
		if w.Code != code || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s %s got %d want %d %s", method, path, w.Code, code, w.Body.String())
		}
		return w.Body.Bytes()
	}
	read := func(person status, path string, revision int64, who string) {
		t.Helper()
		var got preferences.Record
		raw := call(person, "GET", path, "", 200)
		if json.Unmarshal(raw, &got) != nil || got.Revision != revision || revision == 0 && got.Values != nil || revision != 0 && (got.Values == nil || got.DisplayName != who) {
			t.Fatalf("unexpected record %s", raw)
		}
	}
	raw := func(rev int, name string) string {
		v := preferences.Record{Revision: int64(rev), Values: &preferences.Values{DisplayName: name, Layout: "grid", Sort: "Name A–Z", Language: "fr-FR", Zone: "Africa/Lome", Samples: true, Confirm: false}}
		data, _ := json.Marshal(v)
		return string(data)
	}
	const path = "/v1/preferences"
	call(status{}, "GET", path, "", 401)
	read(a, path, 0, "")
	call(a, "PUT", path, raw(0, "Desk"), 200)
	read(b, path, 1, "Desk")
	call(b, "PUT", path, raw(1, "Mobile"), 200)
	for _, old := range []int{0, 1, 9} {
		stale := call(a, "PUT", path, raw(old, "Stale"), 409)
		if !strings.Contains(string(stale), `"displayName":"Mobile"`) || !strings.Contains(string(stale), `"revision":2`) {
			t.Fatal("lost current version")
		}
	}
	read(a, path, 2, "Mobile")
	read(member, path, 0, "")
	call(a, "PUT", path, raw(2, "Desk"), 200)
	read(b, path, 3, "Desk")
	var d projectsync.Directory
	if err := json.Unmarshal(call(a, "POST", "/v1/organisations/create", `{"name":"XYZ","locale":"en","zone":"UTC"}`, 200), &d); err != nil {
		t.Fatal(err)
	}
	org := "/organisations/" + d.Created + path
	read(b, org, 0, "")
	call(a, "PUT", org, raw(0, "Work"), 200)
	read(b, org, 1, "Work")
	read(b, path, 3, "Desk")
	invite := fmt.Sprintf(`{"id":%q,"email":%q,"role":"editor"}`, d.Created, member.Email)
	call(a, "POST", "/v1/organisations/invite", invite, 200)
	call(member, "GET", org, "", 403)
	call(member, "POST", "/v1/organisations/accept", fmt.Sprintf(`{"id":%q}`, d.Created), 200)
	read(member, org, 0, "")
	call(member, "PUT", org, raw(0, "Editor"), 200)
	read(member, org, 1, "Editor")
	read(a, org, 1, "Work")
	call(a, "POST", "/v1/organisations/role", strings.Replace(invite, "editor", "reviewer", 1), 200)
	call(member, "PUT", org, raw(1, "New"), 403)
	call(a, "POST", "/v1/organisations/remove", fmt.Sprintf(`{"id":%q,"email":%q}`, d.Created, member.Email), 200)
	call(member, "GET", org, "", 403)
}
