package accountbridge

import (
	"bytes"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"strings"

	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
)

const reviewsPrefix = "/api/account/reviews"

// Keep image access behind the installation's generation and a current
// account session. There is no cached, anonymous or off-origin fallback.
func (b *bridge) reviews(w http.ResponseWriter, r *http.Request) {
	a := b.active
	if !a.session.valid() {
		fail(w, 401)
		return
	}
	if a.rejected || !a.transfers.Load() || a.role == "reviewer" && r.Method != "GET" {
		fail(w, 403)
		return
	}
	if r.URL.RawQuery != "" || r.URL.RawPath != "" || r.URL.ForceQuery || r.Header.Get("Content-Encoding") != "" ||
		r.Method != "POST" && r.ContentLength != 0 {
		fail(w, 400)
		return
	}
	suffix := strings.TrimPrefix(r.URL.Path, reviewsPrefix)
	parts := strings.Split(strings.TrimPrefix(suffix, "/"), "/")
	var body io.Reader
	var result any
	switch {
	case suffix == "" && r.Method == "GET":
		result = &[]projectsync.ReviewInvitation{}
	case suffix == "" && r.Method == "POST":
		kind, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || kind != "application/json" {
			fail(w, 400)
			return
		}
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, projectsync.ReviewLimit))
		if err != nil {
			reply(w, 413, map[string]string{"error": "Keep the selected JPEGs within 12 MiB."})
			return
		}
		body = bytes.NewReader(data)
		result = &projectsync.ReviewInvitation{}
	case len(parts) == 1 && r.Method == "DELETE" && validID.MatchString(parts[0]):
		result = &struct {
			Revoked bool `json:"revoked"`
		}{}
	case len(parts) == 3 && r.Method == "GET" && validID.MatchString(parts[0]) && project.ValidID(parts[1]) &&
		(parts[2] == "preview" || parts[2] == "original"):
		result = &struct {
			Image string `json:"image"`
		}{}
	default:
		fail(w, 400)
		return
	}
	host := b.accountRemote()
	req, err := http.NewRequestWithContext(r.Context(), r.Method, host.origin+"/v1/reviews"+suffix, body)
	if err != nil {
		fail(w, 503)
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Cache-Control", "no-store")
	resp, err := host.client.Do(withToken(req, a.session))
	if err != nil {
		fail(w, 503)
		return
	}
	defer resp.Body.Close()
	client := projectClient{host, a.session, a.transfers}
	if client.revoked(resp) {
		fail(w, resp.StatusCode)
		return
	}
	if !a.session.valid() {
		fail(w, 401)
		return
	}
	expected := ""
	if a.organisation != nil {
		expected = a.organisation.ID
	}
	if resp.Header.Get("X-Studio-Account") != a.AccountID || resp.Header.Get("X-Studio-Organisation") != expected {
		fail(w, 503)
		return
	}
	if resp.StatusCode != 200 {
		switch resp.StatusCode {
		case 400, 403, 404, 409, 413:
			reply(w, resp.StatusCode, map[string]string{"error": "Check the review, recipient and current synced revision."})
		default:
			fail(w, 503)
		}
		return
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, project.MaxBytes+1024))
	d := json.NewDecoder(bytes.NewReader(data))
	d.DisallowUnknownFields()
	if err != nil || len(data) >= project.MaxBytes+1024 || d.Decode(result) != nil || d.Decode(new(any)) != io.EOF {
		fail(w, 503)
		return
	}
	if !a.session.valid() {
		fail(w, 401)
		return
	}
	reply(w, 200, result)
}
