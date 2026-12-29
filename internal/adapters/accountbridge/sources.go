package accountbridge

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"time"

	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func (c projectClient) Source(ctx context.Context, id, slot string, index int, revision int64, in *projectsync.Piece) (projectsync.Piece, error) {
	var out projectsync.Piece
	if !c.enabled.Load() || !c.session.valid() {
		return out, projectsync.ErrAccess
	}
	if !project.ValidID(id) || !projectsync.ValidPart(slot, index, in != nil) {
		return out, projectsync.ErrTransfer
	}
	path := c.origin + "/v1/projects/" + id + "/sources/" + slot + "/" + strconv.Itoa(index)
	var body io.Reader
	method := "GET"
	if in != nil {
		b, err := json.Marshal(in.Wire(slot))
		if err != nil {
			return out, err
		}
		method = "PUT"
		body = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, path, body)
	if err != nil {
		return out, projectsync.ErrTransfer
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("If-Match", strconv.FormatInt(revision, 10))
	resp, err := c.client.Do(withToken(req, c.session))
	if err != nil {
		return out, projectsync.ErrTransfer
	}
	defer resp.Body.Close()
	if c.revoked(resp) {
		return out, projectsync.ErrAccess
	}
	if resp.Header.Get("X-Studio-Account") != c.AccountID {
		return out, projectsync.ErrTransfer
	}
	switch resp.StatusCode {
	case 413:
		return out, projectsync.ErrQuota
	case 404:
		return out, project.ErrMissing
	case 409:
		return out, project.ErrConflict
	case 400:
		return out, project.ErrInvalid
	case 200:
	default:
		return out, projectsync.ErrTransfer
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, projectsync.MaxEnvelope+1))
	if err != nil || len(raw) > projectsync.MaxEnvelope || json.Unmarshal(raw, out.Wire(slot)) != nil || !c.Expiry.After(time.Now()) {
		return projectsync.Piece{}, unavailable
	}
	if slot == "mix" {
		if !out.Manifest.Valid(false) {
			return projectsync.Piece{}, unavailable
		}
		return out, nil
	}
	if !out.Valid(slot) || out.Next < 0 || out.Next > out.Count() || out.ShareAudio || out.ReplacePending != "" || index >= 0 && in == nil && !out.Fits(slot, index) {
		return projectsync.Piece{}, unavailable
	}
	return out, nil
}
