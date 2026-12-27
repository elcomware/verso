package drive

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/elcomware/social-studio/internal/project"
)

func allowed(mime string) bool {
	switch mime {
	case "application/json", "image/jpeg", "image/png", "image/webp", "image/gif",
		"video/mp4", "video/webm", "video/quicktime", "audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/mp4", "audio/aac", "audio/ogg", "audio/webm", "audio/flac":
		return true
	}
	return false
}
func limit(mime string) int64 {
	if mime == "application/json" {
		return project.MaxBytes
	}
	return MaxBytes
}
func validate(mime string, b []byte) error {
	if !allowed(mime) || len(b) == 0 {
		return ErrInvalid
	}
	if int64(len(b)) > limit(mime) {
		return ErrTooLarge
	}
	if mime == "application/json" {
		var p project.Project
		dec := json.NewDecoder(bytes.NewReader(b))
		dec.DisallowUnknownFields()
		if dec.Decode(&p) != nil || dec.Decode(new(any)) != io.EOF {
			return ErrInvalid
		}
		for _, page := range p.Pages {
			if page.Edition == "account-brand" {
				return ErrDenied
			}
		}
		if p.Validate() != nil {
			return ErrInvalid
		}
		return nil
	}
	if len(b) < 8 {
		return ErrInvalid
	}
	valid := false
	switch mime {
	case "image/jpeg", "image/webp", "image/png", "image/gif":
		valid = http.DetectContentType(b) == mime
	case "video/mp4", "video/quicktime", "audio/mp4":
		valid = len(b) >= 12 && string(b[4:8]) == "ftyp"
	case "audio/webm", "video/webm":
		valid = bytes.HasPrefix(b, []byte{0x1a, 0x45, 0xdf, 0xa3})
	case "audio/mpeg", "audio/mp3", "audio/aac":
		valid = string(b[:3]) == "ID3" || b[0] == 0xff && b[1]&0xe0 == 0xe0
	case "audio/x-wav", "audio/wav":
		valid = len(b) >= 44 && string(b[:4]) == "RIFF" && string(b[8:12]) == "WAVE"
	case "audio/ogg":
		valid = string(b[:4]) == "OggS"
	case "audio/flac":
		valid = string(b[:4]) == "fLaC"
	}
	if !valid {
		return ErrInvalid
	}
	return nil
}

// The session URL is opaque. Accept only Google's documented upload origin
// and route, and never persist it, log it or follow redirects.
func uploadSession(raw string) bool {
	if len(raw) > 8192 || !strings.HasPrefix(raw, uploadsURL+"?") {
		return false
	}
	u, err := url.Parse(raw)
	if err != nil || u.Fragment != "" || u.User != nil {
		return false
	}
	q, err := url.ParseQuery(u.RawQuery)
	return err == nil && q.Get("upload_id") != "" && q.Get("uploadType") == "resumable" && len(q["upload_id"]) == 1 && !q.Has("access_token") && !q.Has("key")
}

// Upload always creates a fresh file. The app never replaces a project's
// bytes or writes an existing original, even after a transport interruption.
func (c *Client) Upload(ctx context.Context, parentID, name, mime string, data []byte) (Entry, error) {
	if err := validate(mime, data); err != nil {
		return Entry{}, err
	}
	parent, err := c.destination(ctx, parentID, name)
	if err != nil {
		return Entry{}, err
	}
	sum := digest(data)
	props := map[string]string{"ssScope": c.scope, "ssKind": "copy", "ssDigest": sum, "ssMime": mime}
	q := url.Values{"uploadType": {"resumable"}, "fields": {fields}}
	h := make(http.Header)
	h.Set("X-Upload-Content-Type", mime)
	h.Set("X-Upload-Content-Length", strconv.Itoa(len(data)))
	_, headers, err := c.send(ctx, "POST", uploadsURL+"?"+q.Encode(), attributes(parent.ID, name, mime, props), h, 32<<10)
	if err != nil {
		return Entry{}, err
	}
	target := headers.Get("Location")
	if !uploadSession(target) {
		return Entry{}, ErrUnavailable
	}
	body, _, err := c.send(ctx, "PUT", target, data, http.Header{"Content-Type": {mime}}, 128<<10)
	if err != nil {
		return Entry{}, err
	}
	var f file
	if json.Unmarshal(body, &f) != nil {
		return Entry{}, ErrUnavailable
	}
	if err = f.check(c.scope, "copy", parent.ID); err != nil {
		return Entry{}, err
	}
	if f.Name != name || f.Size != int64(len(data)) || f.Mime != mime || f.Props["ssDigest"] != sum {
		return Entry{}, ErrConflict
	}
	return f.entry(), nil
}

// Download returns a verified copy only. The caller decides whether to
// save a new local draft, and never needs to overwrite an existing one.
func (c *Client) Download(ctx context.Context, id string) (Entry, []byte, error) {
	root, err := c.workspace(ctx, false)
	if err != nil {
		return Entry{}, nil, err
	}
	f, err := c.resolve(ctx, root, id, false, "")
	if err != nil {
		return Entry{}, nil, err
	}
	if f.Mime == folderMIME {
		return Entry{}, nil, ErrInvalid
	}
	b, _, err := c.send(ctx, "GET", filesURL+"/"+id+"?alt=media", nil, f.conditional(), f.Size)
	if err != nil {
		return Entry{}, nil, err
	}
	if int64(len(b)) != f.Size || digest(b) != f.Props["ssDigest"] {
		return Entry{}, nil, ErrConflict
	}
	if err = validate(f.Mime, b); err != nil {
		return Entry{}, nil, err
	}
	return f.entry(), b, nil
}
