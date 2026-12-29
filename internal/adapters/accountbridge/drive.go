package accountbridge

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/infrastructure/google/drive"
	features "github.com/elcomware/verso/internal/infrastructure/release"
)

func (b *bridge) localDriveAllowed(ctx context.Context) bool {
	return b.config.Features.Enabled(features.Drive) && b.config.Build.Apply(b.config.localTier(ctx), nil).Enabled("sync.google")
}

// A personal Drive is never implicitly a team drive. Only the owner of
// a client workspace may export it to that owner's Google account.
func (b *bridge) driveClient(ctx context.Context) (*drive.Client, int) {
	a := b.active
	if d := b.device; d != nil {
		if !d.linked() {
			return nil, 403
		}
		return d.client, 200
	}
	grant, status := b.authorise(ctx, "projects.write", false, "")
	if status != 200 {
		return nil, status
	}
	if grant.Role != "owner" || grant.ID != a.workspaceID() {
		return nil, 403
	}
	name := "Personal"
	if a.organisation != nil {
		org := grant.Organisation
		if org == nil || org.ID != a.workspaceID() || org.Pending || org.Role != "owner" {
			return nil, 403
		}
		name = org.Name
	} else if grant.Organisation != nil {
		return nil, 403
	}
	v, status := b.remote.call(ctx, "google/drive-token", a.Token, map[string]string{})
	if status != 200 {
		return nil, status
	}
	owner, space := a.driveIDs(b.remote.origin, v)
	c, err := drive.New(v.DriveToken, v.GoogleSubject, owner, space, name)
	if err != nil {
		return nil, 403
	}
	return c, 200
}

// The disposable Google-only test service issues new Verso account IDs
// on every run. Use the installed profile's personal Drive namespace only
// after the live owner and separate Drive grant checks above. An organisation
// or a regular hosted account always retains its own Verso identifiers.
func (a *workspace) driveIDs(origin string, grant result) (string, string) {
	if a.organisation == nil && origin == "http://127.0.0.1:7892" && grant.GoogleOnly && grant.GoogleSubject != "" {
		id := profileID(grant.GoogleSubject)
		return id, id
	}
	return a.AccountID, a.workspaceID()
}

func driveReply(w http.ResponseWriter, value any, err error) {
	if err == nil {
		reply(w, 200, value)
		return
	}
	status := 503
	switch {
	case errors.Is(err, drive.ErrInvalid):
		status = 400
	case errors.Is(err, drive.ErrConflict):
		status = 409
	case errors.Is(err, drive.ErrDenied):
		status = 403
	case errors.Is(err, drive.ErrMissing):
		status = 404
	case errors.Is(err, drive.ErrTooLarge):
		status = 413
	}
	reply(w, status, map[string]string{"error": "Drive could not complete this request."})
}
func (b *bridge) driveAPI(w http.ResponseWriter, r *http.Request) {
	a := b.active
	if b.device != nil {
		// Check the installation grant before every chunk, including reads
		// from the in-memory transfer buffer after a grant expires.
		if !b.device.linked() || !b.localDriveAllowed(r.Context()) {
			a.transfer.stop()
			fail(w, 403)
			return
		}
	} else if !a.session.valid() {
		fail(w, 401)
		return
	}
	if r.URL.RawPath != "" || len(r.URL.RawQuery) > 4096 {
		fail(w, 400)
		return
	}
	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		fail(w, 400)
		return
	}
	for _, v := range q {
		if len(v) != 1 {
			fail(w, 400)
			return
		}
	}
	// Extend only private file operations on the loopback HTTP host.
	_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(190 * time.Second))
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Minute)
	defer cancel()
	op := strings.TrimPrefix(r.URL.Path, "/api/drive")
	kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if op == "/part" && r.Method == "POST" && kind == "application/json" && len(q) == 0 {
		b.drivePart(w, r.WithContext(ctx))
		return
	}
	var fields map[string]string
	switch op {
	case "":
		if r.Method != "GET" || len(q) > 1 || len(q) == 1 && !q.Has("parent") {
			fail(w, 400)
			return
		}
	case "/download":
		if r.Method != "GET" || len(q) != 1 || q.Get("id") == "" {
			fail(w, 400)
			return
		}
	case "/upload":
		if r.Method != "POST" || kind == "" || q.Get("name") == "" || len(q) > 2 || len(q) == 2 && !q.Has("parent") {
			fail(w, 400)
			return
		}
	case "/folder", "/rename", "/move":
		d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		if r.Method != "POST" || len(q) != 0 || kind != "application/json" || d.Decode(&fields) != nil || d.Decode(new(any)) != io.EOF || len(fields) > 2 {
			fail(w, 400)
			return
		}
		for key := range fields {
			if !(key == "id" && op != "/folder" || key == "name" && op != "/move" || key == "parent" && op != "/rename") {
				fail(w, 400)
				return
			}
		}
		_, parent := fields["parent"]
		if op != "/folder" && fields["id"] == "" || op != "/move" && fields["name"] == "" || op == "/move" && !parent {
			fail(w, 400)
			return
		}
	default:
		http.NotFound(w, r)
		return
	}
	c, status := b.driveClient(ctx)
	if status != 200 {
		fail(w, status)
		return
	}
	var item any
	switch op {
	case "":
		item, err = c.List(ctx, q.Get("parent"))
	case "/folder":
		item, err = c.CreateFolder(ctx, fields["parent"], fields["name"])
	case "/rename":
		item, err = c.Rename(ctx, fields["id"], fields["name"])
	case "/move":
		item, err = c.Move(ctx, fields["id"], fields["parent"])
	case "/upload":
		data, e := io.ReadAll(http.MaxBytesReader(w, r.Body, drive.MaxBytes))
		if e != nil {
			driveReply(w, nil, drive.ErrTooLarge)
			return
		}
		item, err = c.Upload(ctx, q.Get("parent"), q.Get("name"), kind, data)
	case "/download":
		entry, data, e := c.Download(ctx, q.Get("id"))
		if e != nil {
			driveReply(w, nil, e)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Disposition", "attachment")
		w.Header().Set("Content-Type", entry.Mime)
		_, _ = w.Write(data)
		return
	}
	driveReply(w, item, err)
}
