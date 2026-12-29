package accountbridge

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"

	"github.com/elcomware/verso/internal/adapters/preferences"
)

func (b *bridge) preferences(w http.ResponseWriter, r *http.Request) {
	if r.URL.RawPath != "" || r.URL.RawQuery != "" || r.URL.ForceQuery || r.Method != "GET" && r.Method != "PUT" {
		fail(w, 400)
		return
	}
	a := b.active
	if !a.session.valid() || a.rejected {
		fail(w, 401)
		return
	}
	var body io.Reader
	var previous int64
	if r.Method == "PUT" {
		v, err := preferences.Request(r)
		if err != nil {
			fail(w, 400)
			return
		}
		previous = v.Revision
		data, _ := json.Marshal(v)
		body = bytes.NewReader(data)
	}
	if _, status := b.authorise(r.Context(), "projects.read", false, ""); status != 200 {
		fail(w, status)
		return
	}
	remote := b.accountRemote()
	req, err := http.NewRequestWithContext(r.Context(), r.Method, remote.origin+"/v1/preferences", body)
	if err != nil {
		fail(w, 503)
		return
	}
	req.Header.Set("Authorization", "Bearer "+a.Token)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Cache-Control", "no-store")
	res, err := remote.client.Do(req)
	if err != nil {
		fail(w, 503)
		return
	}
	defer res.Body.Close()
	switch res.StatusCode {
	case 200, 409:
	case 400, 401, 403, 429:
		fail(w, res.StatusCode)
		return
	default:
		fail(w, 503)
		return
	}
	expected := ""
	if a.organisation != nil {
		expected = a.workspaceID()
	}
	if res.Header.Get("X-Studio-Organisation") != expected || r.Method == "GET" && res.StatusCode != 200 {
		fail(w, 503)
		return
	}
	v, err := preferences.Read(res.Body, true)
	if err != nil || v.Revision == 0 && v.Values != nil || r.Method == "PUT" && res.StatusCode == 200 && v.Revision != previous+1 {
		fail(w, 503)
		return
	}
	reply(w, res.StatusCode, v)
}
