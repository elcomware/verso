// Package drive stores opt-in copies in a user's Google Drive. The caller
// supplies an authenticated Studio membership and a verified Google subject.
// The browser never chooses an origin, an access token or an app property.
package drive

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	Scope      = "https://www.googleapis.com/auth/drive.file"
	MaxBytes   = 48 << 20
	filesURL   = "https://www.googleapis.com/drive/v3/files"
	uploadsURL = "https://www.googleapis.com/upload/drive/v3/files"
	fields     = "id,name,mimeType,parents,appProperties,ownedByMe,trashed,size,sha256Checksum,version"
	folderMIME = "application/vnd.google-apps.folder"
)

var (
	ErrInvalid     = errors.New("invalid Drive request")
	ErrDenied      = errors.New("Drive access denied")
	ErrMissing     = errors.New("Drive item unavailable")
	ErrConflict    = errors.New("Drive item changed or name already taken")
	ErrTooLarge    = errors.New("Drive transfer limit exceeded")
	ErrUnavailable = errors.New("Drive unavailable")
	fileID         = regexp.MustCompile(`^[A-Za-z0-9_-]{1,256}$`)
	digestID       = regexp.MustCompile(`^[a-f0-9]{64}$`)
)

type Entry struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	ParentID string `json:"parentId"`
	Mime     string `json:"mime"`
	Digest   string `json:"digest"`
	Size     int64  `json:"size"`
	Folder   bool   `json:"folder"`
}
type Listing struct {
	Folder  Entry   `json:"folder"`
	Entries []Entry `json:"entries"`
}

type Client struct {
	token, owner, scope, name string
	http                      *http.Client
}

// New does not connect to Drive. The Google subject must come from the same
// verified OAuth login as token. Never substitute an email or display name.
func New(token, subject, accountID, workspaceID, workspaceName string) (*Client, error) {
	if len(token) > 8192 || token == "" || strings.IndexFunc(token, func(r rune) bool { return r <= 32 || r >= 127 }) >= 0 {
		return nil, ErrDenied
	}
	for _, v := range []string{subject, accountID, workspaceID} {
		if v == "" || len(v) > 512 || strings.TrimSpace(v) != v || !utf8.ValidString(v) || strings.IndexFunc(v, unicode.IsControl) >= 0 {
			return nil, ErrInvalid
		}
	}
	name := strings.TrimSpace(strings.NewReplacer("/", " · ", "\\", " · ").Replace(workspaceName))
	if !validName(name) {
		return nil, ErrInvalid
	}
	owner := digest([]byte("studio-drive-v1\x00" + subject + "\x00" + accountID))
	c := &Client{token: token, owner: owner, scope: digest([]byte(owner + "\x00" + workspaceID)), name: name}
	c.http = &http.Client{Timeout: 120 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	return c, nil
}
func digest(b []byte) string { s := sha256.Sum256(b); return hex.EncodeToString(s[:]) }
func validName(n string) bool {
	return n != "" && n != "." && n != ".." && strings.TrimSpace(n) == n && len(n) <= 400 && utf8.ValidString(n) && !strings.ContainsAny(n, "/\\") && strings.IndexFunc(n, unicode.IsControl) < 0
}

// All request URLs below are built here from constants and validated IDs.
// Provider error bodies and transport errors can contain private identifiers,
// session URLs or other confidential data. Return stable errors only.
func (c *Client) send(ctx context.Context, method, target string, body []byte, h http.Header, limit int64) ([]byte, http.Header, error) {
	req, err := http.NewRequestWithContext(ctx, method, target, bytes.NewReader(body))
	if err != nil {
		return nil, nil, ErrInvalid
	}
	if h != nil {
		req.Header = h.Clone()
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	if len(body) > 0 && req.Header.Get("Content-Type") == "" {
		req.Header.Set("Content-Type", "application/json; charset=UTF-8")
	}
	res, err := c.http.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return nil, nil, ctx.Err()
		}
		return nil, nil, ErrUnavailable
	}
	defer res.Body.Close()
	switch res.StatusCode {
	case 200, 201:
	case 400:
		return nil, nil, ErrInvalid
	case 401, 403:
		return nil, nil, ErrDenied
	case 404, 410:
		return nil, nil, ErrMissing
	case 409, 412:
		return nil, nil, ErrConflict
	case 413:
		return nil, nil, ErrTooLarge
	default:
		return nil, nil, ErrUnavailable
	}
	if res.ContentLength > limit {
		return nil, nil, ErrTooLarge
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if err != nil {
		return nil, nil, ErrUnavailable
	}
	if int64(len(data)) > limit {
		return nil, nil, ErrTooLarge
	}
	return data, res.Header, nil
}
func (c *Client) metadata(ctx context.Context, method, path string, q url.Values, body []byte, h http.Header, out any) (string, error) {
	if q == nil {
		q = make(url.Values)
	}
	if !q.Has("fields") {
		q.Set("fields", fields)
	}
	b, headers, err := c.send(ctx, method, filesURL+path+"?"+q.Encode(), body, h, 2<<20)
	if err != nil {
		return "", err
	}
	if json.Unmarshal(b, out) != nil {
		return "", ErrUnavailable
	}
	return headers.Get("ETag"), nil
}
