package drive

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"sync"
)

type file struct {
	ID      string            `json:"id"`
	Name    string            `json:"name"`
	Mime    string            `json:"mimeType"`
	Parents []string          `json:"parents"`
	Props   map[string]string `json:"appProperties"`
	Owned   bool              `json:"ownedByMe"`
	Trashed bool              `json:"trashed"`
	Size    int64             `json:"size,string,omitempty"`
	Sum     string            `json:"sha256Checksum,omitempty"`
	Version string            `json:"version"`
	etag    string
}

func (f file) entry() Entry {
	e := Entry{ID: f.ID, Name: f.Name, Mime: f.Mime, Size: f.Size, Digest: f.Props["ssDigest"], Folder: f.Mime == folderMIME}
	if f.Props["ssKind"] != "workspace" {
		e.ParentID = f.Parents[0]
	}
	return e
}
func (f file) check(scope, kind, parent string) error {
	if f.Trashed || !f.Owned || !fileID.MatchString(f.ID) || f.ID == "root" || len(f.Parents) != 1 || !fileID.MatchString(f.Parents[0]) || f.Parents[0] == f.ID || f.Props["ssScope"] != scope {
		return ErrDenied
	}
	if parent != "" && parent != "root" && f.Parents[0] != parent {
		return ErrDenied
	}
	if !validName(f.Name) {
		return ErrInvalid
	}
	tag := f.Props["ssKind"]
	if kind != "" && tag != kind || kind == "" && tag != "folder" && tag != "copy" {
		return ErrDenied
	}
	if tag == "copy" {
		if len(f.Props) != 4 || !allowed(f.Mime) || f.Mime != f.Props["ssMime"] || !digestID.MatchString(f.Props["ssDigest"]) {
			return ErrDenied
		}
		if f.Sum != "" && f.Sum != f.Props["ssDigest"] {
			return ErrConflict
		}
		if f.Size < 1 || f.Size > limit(f.Mime) {
			return ErrTooLarge
		}
	} else if len(f.Props) != 2 || f.Mime != folderMIME {
		return ErrDenied
	}
	return nil
}

func (c *Client) find(ctx context.Context, parent, scope, kind string) ([]file, error) {
	if !fileID.MatchString(parent) {
		return nil, ErrInvalid
	}
	query := "trashed=false and '" + parent + "' in parents and appProperties has { key='ssScope' and value='" + scope + "' }"
	if kind != "" {
		query += " and appProperties has { key='ssKind' and value='" + kind + "' }"
	}
	q := url.Values{"q": {query}, "spaces": {"drive"}, "corpora": {"user"}, "pageSize": {"100"}, "fields": {"nextPageToken,incompleteSearch,files(" + fields + ")"}}
	var rows []file
	seen := map[string]bool{}
	for page := 0; page < 20; page++ {
		var result struct {
			Files      []file `json:"files"`
			Next       string `json:"nextPageToken"`
			Incomplete bool   `json:"incompleteSearch"`
		}
		if _, err := c.metadata(ctx, "GET", "", q, nil, nil, &result); err != nil {
			return nil, err
		}
		if result.Incomplete {
			return nil, ErrUnavailable
		}
		for _, f := range result.Files {
			if err := f.check(scope, kind, parent); err != nil {
				return nil, err
			}
			if seen[f.ID] {
				return nil, ErrConflict
			}
			seen[f.ID] = true
			rows = append(rows, f)
		}
		if result.Next == "" {
			return rows, nil
		}
		q.Set("pageToken", result.Next)
	}
	return nil, ErrTooLarge
}

func attributes(parent, name, mime string, props map[string]string) []byte {
	b, _ := json.Marshal(map[string]any{"parents": []string{parent}, "name": name, "mimeType": mime, "appProperties": props})
	return b
}
func (c *Client) makeDir(ctx context.Context, parent, scope, kind, name string) (file, error) {
	props := map[string]string{"ssScope": scope, "ssKind": kind}
	var f file
	_, err := c.metadata(ctx, "POST", "", nil, attributes(parent, name, folderMIME, props), nil, &f)
	if err != nil {
		return file{}, err
	}
	if err = f.check(scope, kind, parent); err != nil {
		return file{}, err
	}
	if f.Name != name {
		return file{}, ErrConflict
	}
	return f, nil
}
func (c *Client) special(ctx context.Context, parent, scope, kind, name string, create bool) (file, error) {
	rows, err := c.find(ctx, parent, scope, kind)
	if err != nil {
		return file{}, err
	}
	switch len(rows) {
	case 0:
		if !create {
			return file{}, ErrMissing
		}
		return c.makeDir(ctx, parent, scope, kind, name)
	case 1:
		return rows[0], nil
	default:
		return file{}, ErrConflict
	}
}

// Root discovery is by private properties, never display name. The app
// folder is per Studio user and Google subject. Every visible item beneath
// a workspace carries the additional workspace scope. Serialize local root
// creation. Ambiguous roots from concurrent devices require reconciliation.
var roots [128]sync.Mutex

func (c *Client) workspace(ctx context.Context, create bool) (file, error) {
	if create {
		m := &roots[c.owner[0]]
		m.Lock()
		defer m.Unlock()
	}
	app, err := c.special(ctx, "root", c.owner, "app", "Social Studio", create)
	if err != nil {
		return file{}, err
	}
	return c.special(ctx, app.ID, c.scope, "workspace", c.name, create)
}
func (c *Client) get(ctx context.Context, id string) (file, error) {
	if !fileID.MatchString(id) || id == "root" {
		return file{}, ErrInvalid
	}
	var f file
	tag, err := c.metadata(ctx, "GET", "/"+id, nil, nil, nil, &f)
	if err != nil {
		return file{}, err
	}
	if f.ID != id {
		return file{}, ErrDenied
	}
	if err = f.check(c.scope, "", ""); err != nil {
		return file{}, err
	}
	f.etag = tag
	return f, nil
}

// Check the entire ancestry. A valid file moved out of its workspace in
// Drive cannot be used here. Exclude the source subtree when moving folders.
func (c *Client) resolve(ctx context.Context, root file, id string, folder bool, exclude string) (file, error) {
	if id == "" || id == root.ID {
		if !folder {
			return file{}, ErrDenied
		}
		return root, nil
	}
	var first file
	seen := map[string]bool{}
	for len(seen) < 32 {
		if id == exclude || seen[id] {
			return file{}, ErrConflict
		}
		seen[id] = true
		f, err := c.get(ctx, id)
		if err != nil {
			return file{}, err
		}
		if (folder || len(seen) > 1) && f.Mime != folderMIME {
			return file{}, ErrInvalid
		}
		if len(seen) == 1 {
			first = f
		}
		id = f.Parents[0]
		if id == root.ID {
			return first, nil
		}
	}
	return file{}, ErrConflict
}
func (c *Client) List(ctx context.Context, parentID string) (Listing, error) {
	root, err := c.workspace(ctx, parentID == "")
	if err != nil {
		return Listing{}, err
	}
	parent, err := c.resolve(ctx, root, parentID, true, "")
	if err != nil {
		return Listing{}, err
	}
	rows, err := c.find(ctx, parent.ID, c.scope, "")
	if err != nil {
		return Listing{}, err
	}
	listing := Listing{Folder: parent.entry(), Entries: make([]Entry, 0, len(rows))}
	for _, f := range rows {
		listing.Entries = append(listing.Entries, f.entry())
	}
	slices.SortFunc(listing.Entries, func(a, b Entry) int {
		if a.Folder != b.Folder {
			if a.Folder {
				return -1
			}
			return 1
		}
		return strings.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name))
	})
	return listing, nil
}

func (c *Client) availableName(ctx context.Context, parentID, name, except string) error {
	rows, err := c.find(ctx, parentID, c.scope, "")
	if err != nil {
		return err
	}
	return roomForEntry(rows, name, except)
}

// Leave room below the bounded 20-page listing for concurrent changes.
// A full destination may still be browsed, renamed and organised.
func roomForEntry(rows []file, name, except string) error {
	present := false
	for _, f := range rows {
		if except != "" && f.ID == except {
			present = true
		} else if strings.EqualFold(name, f.Name) {
			return ErrConflict
		}
	}
	if !present && len(rows) >= 1500 {
		return ErrTooLarge
	}
	return nil
}
func (c *Client) destination(ctx context.Context, parentID, name string) (file, error) {
	if !validName(name) {
		return file{}, ErrInvalid
	}
	root, err := c.workspace(ctx, parentID == "")
	if err != nil {
		return file{}, err
	}
	parent, err := c.resolve(ctx, root, parentID, true, "")
	if err != nil {
		return file{}, err
	}
	return parent, c.availableName(ctx, parent.ID, name, "")
}
func (c *Client) CreateFolder(ctx context.Context, parentID, name string) (Entry, error) {
	parent, err := c.destination(ctx, parentID, name)
	if err != nil {
		return Entry{}, err
	}
	f, err := c.makeDir(ctx, parent.ID, c.scope, "folder", name)
	if err != nil {
		return Entry{}, err
	}
	return f.entry(), nil
}
func (c *Client) Rename(ctx context.Context, id, name string) (Entry, error) {
	if !validName(name) {
		return Entry{}, ErrInvalid
	}
	return c.modify(ctx, id, name, "")
}
func (c *Client) Move(ctx context.Context, id, parentID string) (Entry, error) {
	return c.modify(ctx, id, "", parentID)
}
func (f file) conditional() http.Header {
	h := make(http.Header)
	if f.etag != "" {
		h.Set("If-Match", f.etag)
	}
	return h
}
func (c *Client) modify(ctx context.Context, id, name, parentID string) (Entry, error) {
	root, err := c.workspace(ctx, false)
	if err != nil {
		return Entry{}, err
	}
	f, err := c.resolve(ctx, root, id, false, "")
	if err != nil {
		return Entry{}, err
	}
	q := make(url.Values)
	patch := map[string]string{}
	if name == "" {
		parent, err := c.resolve(ctx, root, parentID, true, id)
		if err != nil {
			return Entry{}, err
		}
		parentID, name = parent.ID, f.Name
		q.Set("addParents", parentID)
		q.Set("removeParents", f.Parents[0])
	} else {
		parentID = f.Parents[0]
		patch["name"] = name
	}
	if parentID == f.Parents[0] && name == f.Name {
		return f.entry(), nil
	}
	if err = c.availableName(ctx, parentID, name, id); err != nil {
		return Entry{}, err
	}
	current, err := c.get(ctx, id)
	if err != nil {
		return Entry{}, err
	}
	if current.entry() != f.entry() || current.Version != f.Version {
		return Entry{}, ErrConflict
	}
	body, _ := json.Marshal(patch)
	var out file
	_, err = c.metadata(ctx, "PATCH", "/"+id, q, body, current.conditional(), &out)
	if err != nil {
		return Entry{}, err
	}
	if err = out.check(c.scope, f.Props["ssKind"], parentID); err != nil {
		return Entry{}, err
	}
	want := f.entry()
	want.Name, want.ParentID = name, parentID
	if out.entry() != want {
		return Entry{}, ErrConflict
	}
	return want, nil
}
