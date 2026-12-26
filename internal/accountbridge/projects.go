package accountbridge

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"sync/atomic"
	"time"

	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
)

// Only the Go client handles the account token. Use fixed routes, reject
// redirects, require that the response belongs to the selected profile.
type projectClient struct {
	remote
	session
	enabled *atomic.Bool
}

func (c projectClient) ProjectSyncEnabled() bool { return c.enabled.Load() }

// The account host sets X-Studio-Account only after authenticating the
// session and accepting project sync. A policy refusal on a single project
// (for example a page limit) must not disable the whole workspace.
func (c projectClient) revoked(resp *http.Response) bool {
	if resp.StatusCode == http.StatusUnauthorized ||
		resp.StatusCode == http.StatusForbidden && resp.Header.Get("X-Studio-Account") == "" {
		c.enabled.Store(false)
		return true
	}
	return false
}

var unavailable = errors.New("account projects unavailable")

// Project saves can initiate sync after writing to the device. An offline
// grant may complete that local write only, even if the transport recovers.
type localDraftOnly struct{}

func withoutTransfer(ctx context.Context) context.Context {
	return context.WithValue(ctx, localDraftOnly{}, true)
}

func (c projectClient) request(ctx context.Context, method, id string, expected int64, doc *project.Project, dst any) error {
	return c.fetchProject(ctx, method, id, expected, doc, dst, "")
}

func (c projectClient) fetchProject(ctx context.Context, method, id string, expected int64, doc *project.Project, dst any, suffix string) error {
	if ctx.Value(localDraftOnly{}) == true || !c.enabled.Load() || !c.Expiry.After(time.Now()) {
		return unavailable
	}
	path := c.origin + "/v1/projects"
	if id != "" {
		if !project.ValidID(id) {
			return project.ErrInvalid
		}
		path += "/" + id + suffix
	}
	var body io.Reader
	if doc != nil {
		payload, err := json.Marshal(doc)
		if err != nil || len(payload) > project.MaxBytes {
			return project.ErrInvalid
		}
		body = bytes.NewReader(payload)
	}
	req, err := http.NewRequestWithContext(ctx, method, path, body)
	if err != nil {
		return unavailable
	}
	req.Header.Set("Authorization", "Bearer "+c.Token)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Cache-Control", "no-store")
	if method != "GET" {
		req.Header.Set("If-Match", strconv.FormatInt(expected, 10))
	}
	if doc != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := c.client.Do(req)
	if err != nil {
		return unavailable
	}
	defer resp.Body.Close()
	if c.revoked(resp) {
		return projectsync.ErrAccess
	}
	if resp.Header.Get("X-Studio-Account") != c.AccountID {
		return unavailable
	}
	if resp.StatusCode == 404 {
		return project.ErrMissing
	}
	if resp.StatusCode == 409 {
		return project.ErrConflict
	}
	if resp.StatusCode != 200 {
		return unavailable
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, project.MaxBytes+1))
	if err != nil || len(data) > project.MaxBytes {
		return unavailable
	}
	d := json.NewDecoder(bytes.NewReader(data))
	d.DisallowUnknownFields()
	if d.Decode(dst) != nil || d.Decode(new(any)) != io.EOF {
		return unavailable
	}
	return nil
}
func (c projectClient) Index(ctx context.Context) ([]projectsync.Revision, error) {
	var rows []projectsync.Revision
	err := c.request(ctx, "GET", "", 0, nil, &rows)
	if err == nil && rows == nil {
		err = unavailable
	}
	return rows, err
}
func (c projectClient) Load(ctx context.Context, id string) (project.Project, error) {
	var doc project.Project
	err := c.request(ctx, "GET", id, 0, nil, &doc)
	return doc, err
}
func (c projectClient) Commit(ctx context.Context, id string, rev int64, doc *project.Project) (projectsync.Revision, error) {
	var v projectsync.Revision
	method := "PUT"
	if doc == nil {
		method = "DELETE"
	}
	err := c.request(ctx, method, id, rev, doc, &v)
	return v, err
}

func (c projectClient) Versions(ctx context.Context, id string) ([]projectsync.Version, error) {
	var entries []projectsync.Version
	err := c.fetchProject(ctx, "GET", id, 0, nil, &entries, "/versions")
	return entries, err
}
func (c projectClient) Version(ctx context.Context, id string, revision int64) (project.Project, error) {
	var doc project.Project
	err := c.fetchProject(ctx, "GET", id, 0, nil, &doc, "/versions/"+strconv.FormatInt(revision, 10))
	return doc, err
}
