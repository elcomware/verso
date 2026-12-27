package drive

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// This transport services requests entirely in memory. It never dials.
type fixture struct {
	t                 *testing.T
	files             map[string]file
	blobs             map[string][]byte
	pending           file
	location          string
	writes, downloads int
	conflict          bool
}

func newFixture(t *testing.T) *fixture {
	return &fixture{t: t, files: map[string]file{}, blobs: map[string][]byte{}, location: uploadsURL + "?uploadType=resumable&upload_id=local"}
}
func (s *fixture) client(sub, user, space, name string) *Client {
	c, err := New("test-access", sub, user, space, name)
	if err != nil {
		s.t.Fatal(err)
	}
	c.http.Transport = s
	return c
}

var search = regexp.MustCompile(`^trashed=false and '([a-zA-Z0-9_-]+)' in parents and appProperties has \{ key='ssScope' and value='([a-f0-9]{64})' \}(?: and appProperties has \{ key='ssKind' and value='(app|workspace)' \})?$`)

func (s *fixture) RoundTrip(r *http.Request) (*http.Response, error) {
	t := s.t
	if r.URL.Scheme != "https" || r.URL.Host != "www.googleapis.com" || r.Header.Get("Authorization") != "Bearer test-access" {
		t.Fatal("unexpected request destination or authorisation")
	}
	w := httptest.NewRecorder()
	q := r.URL.Query()
	respond := func(v any) {
		if err := json.NewEncoder(w).Encode(v); err != nil {
			t.Fatal(err)
		}
	}
	switch {
	case r.Method == "GET" && r.URL.Path == "/drive/v3/files":
		parts := search.FindStringSubmatch(q.Get("q"))
		if parts == nil || q.Get("spaces") != "drive" {
			t.Fatalf("unscoped listing %q", q.Get("q"))
		}
		var rows []file
		for _, f := range s.files {
			if f.Parents[0] == parts[1] && f.Props["ssScope"] == parts[2] && (parts[3] == "" || f.Props["ssKind"] == parts[3]) && !f.Trashed {
				rows = append(rows, f)
			}
		}
		slices.SortFunc(rows, func(a, b file) int { return strings.Compare(a.ID, b.ID) })
		next := ""
		if len(rows) > 1 {
			if q.Get("pageToken") == "" {
				next = "second"
				rows = rows[:1]
			} else {
				rows = rows[1:]
			}
		}
		respond(map[string]any{"files": rows, "nextPageToken": next})
	case r.Method == "POST" && (r.URL.Path == "/drive/v3/files" || r.URL.Path == "/upload/drive/v3/files"):
		var f file
		if json.NewDecoder(r.Body).Decode(&f) != nil || len(f.Parents) != 1 || f.Props["ssScope"] == "" || f.Props["ssKind"] == "" || q.Get("fields") != fields {
			t.Fatal("incomplete creation metadata")
		}
		f.ID = fmt.Sprintf("file%d", len(s.files)+1)
		f.Owned = true
		f.Version = "1"
		if r.URL.Path == "/upload/drive/v3/files" {
			if q.Get("uploadType") != "resumable" || r.Header.Get("X-Upload-Content-Type") != f.Mime || r.Header.Get("X-Upload-Content-Length") == "" {
				t.Fatal("invalid upload request")
			}
			s.pending = f
			w.Header().Set("Location", s.location)
		} else {
			if f.Mime != folderMIME {
				t.Fatal("invalid folder")
			}
			s.files[f.ID] = f
			s.writes++
			respond(f)
		}
	case r.Method == "PUT" && r.URL.Path == "/upload/drive/v3/files" && q.Get("upload_id") == "local":
		b, err := io.ReadAll(r.Body)
		f := s.pending
		if err != nil || f.ID == "" || r.Header.Get("Content-Type") != f.Mime || digest(b) != f.Props["ssDigest"] {
			t.Fatal("invalid upload")
		}
		f.Size, f.Sum = int64(len(b)), digest(b)
		s.blobs[f.ID], s.files[f.ID] = b, f
		s.writes++
		respond(f)
		s.pending = file{}
	case strings.HasPrefix(r.URL.Path, "/drive/v3/files/"):
		id := strings.TrimPrefix(r.URL.Path, "/drive/v3/files/")
		f, ok := s.files[id]
		if !ok {
			w.WriteHeader(404)
			break
		}
		switch {
		case r.Method == "GET" && q.Get("alt") == "media":
			s.downloads++
			_, _ = w.Write(s.blobs[id])
		case r.Method == "GET":
			w.Header().Set("ETag", `"head"`)
			respond(f)
		case r.Method == "PATCH":
			if r.Header.Get("If-Match") != `"head"` {
				t.Fatal("missing precondition")
			}
			if s.conflict {
				w.WriteHeader(412)
				break
			}
			var patch map[string]string
			if json.NewDecoder(r.Body).Decode(&patch) != nil {
				t.Fatal("invalid patch")
			}
			if patch["name"] != "" && len(patch) == 1 {
				f.Name = patch["name"]
			} else if q.Get("removeParents") == f.Parents[0] && q.Get("addParents") != "" && len(patch) == 0 {
				f.Parents = []string{q.Get("addParents")}
			} else {
				t.Fatal("unexpected file mutation")
			}
			s.files[id] = f
			s.writes++
			respond(f)
		default:
			t.Fatal("unexpected method")
		}
	default:
		t.Fatal("unexpected route")
	}
	return w.Result(), nil
}
func check(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}
func want(t *testing.T, err, expected error) {
	t.Helper()
	if !errors.Is(err, expected) {
		t.Fatalf("expected %v, got %v", expected, err)
	}
}

var snapshot = []byte(`{"id":"draft","name":"Sales","schema":2,"revision":1,"updated":"2026-12-25T10:00:00Z","locale":"en","format":"square","pages":[{"id":"cover","zoom":100,"size":60,"duration":4,"align":"center","logo":"none","accent":"gold"}]}`)

func TestDriveCopies(t *testing.T) {
	ctx := context.Background()
	s := newFixture(t)
	c := s.client("googleA", "owner", "one", "Client One")
	listing, err := c.List(ctx, "")
	check(t, err)
	if len(listing.Entries) != 0 || !listing.Folder.Folder || listing.Folder.Name != "Client One" || listing.Folder.ParentID != "" || len(s.files) != 2 {
		t.Fatal("wrong root")
	}
	root := listing.Folder
	parent, err := c.CreateFolder(ctx, "", "Launch")
	check(t, err)
	child, err := c.CreateFolder(ctx, parent.ID, "Week 1")
	check(t, err)
	_, err = c.Move(ctx, parent.ID, child.ID)
	want(t, err, ErrConflict)
	_, err = c.Rename(ctx, root.ID, "Wrong")
	want(t, err, ErrDenied)
	item, err := c.Upload(ctx, child.ID, "campaign.json", "application/json", snapshot)
	check(t, err)
	if item.ParentID != child.ID || item.Digest != digest(snapshot) {
		t.Fatal("bad snapshot")
	}
	_, err = c.Upload(ctx, child.ID, "Campaign.json", "application/json", snapshot)
	want(t, err, ErrConflict)
	_, err = c.CreateFolder(ctx, child.ID, "CAMPAIGN.json")
	want(t, err, ErrConflict)
	renamed, err := c.Rename(ctx, item.ID, "Winter.json")
	check(t, err)
	if renamed.Name != "Winter.json" {
		t.Fatal("rename missing")
	}
	moved, err := c.Move(ctx, item.ID, "")
	check(t, err)
	if moved.ParentID != root.ID {
		t.Fatal("move missing")
	}
	listing, err = c.List(ctx, "")
	check(t, err)
	if len(listing.Entries) != 2 || listing.Entries[0] != parent || listing.Entries[1] != moved {
		t.Fatal("pagination failed")
	}
	got, b, err := c.Download(ctx, item.ID)
	check(t, err)
	if got != moved || !bytes.Equal(b, snapshot) {
		t.Fatal("restore changed bytes")
	}
	wav := make([]byte, 44)
	copy(wav, "RIFF")
	copy(wav[8:], "WAVE")
	media, err := c.Upload(ctx, root.ID, "Voice.wav", "audio/wav", wav)
	check(t, err)
	_, b, err = c.Download(ctx, media.ID)
	check(t, err)
	if !bytes.Equal(b, wav) {
		t.Fatal("original changed")
	}
	s.blobs[media.ID][11] ^= 1
	_, b, err = c.Download(ctx, media.ID)
	want(t, err, ErrConflict)
	if b != nil {
		t.Fatal("damaged bytes returned")
	}
	s.conflict = true
	_, err = c.Rename(ctx, item.ID, "Stale.json")
	want(t, err, ErrConflict)
	if s.files[item.ID].Name != "Winter.json" {
		t.Fatal("overwrote a newer entry")
	}
}
func TestScopeEveryOperation(t *testing.T) {
	ctx := context.Background()
	s := newFixture(t)
	c := s.client("sub", "account", "org", "Client")
	parent, err := c.CreateFolder(ctx, "", "Archive")
	check(t, err)
	item, err := c.Upload(ctx, parent.ID, "draft.json", "application/json", snapshot)
	check(t, err)
	for _, other := range []*Client{
		s.client("sub", "account", "personal", "Client"),
		s.client("sub", "different", "org", "Client"),
		s.client("other", "account", "org", "Client"),
	} {
		l, err := other.List(ctx, "")
		check(t, err)
		if len(l.Entries) != 0 || l.Folder.ID == parent.ParentID {
			t.Fatal("scope collision")
		}
		own, err := other.CreateFolder(ctx, "", "Mine")
		check(t, err)
		start := s.writes
		_, err = other.List(ctx, parent.ID)
		want(t, err, ErrDenied)
		_, err = other.CreateFolder(ctx, parent.ID, "Wrong")
		want(t, err, ErrDenied)
		_, err = other.Upload(ctx, parent.ID, "copy.json", "application/json", snapshot)
		want(t, err, ErrDenied)
		_, err = other.Rename(ctx, item.ID, "Wrong")
		want(t, err, ErrDenied)
		_, err = other.Move(ctx, item.ID, own.ID)
		want(t, err, ErrDenied)
		_, err = other.Move(ctx, own.ID, parent.ID)
		want(t, err, ErrDenied)
		_, _, err = other.Download(ctx, item.ID)
		want(t, err, ErrDenied)
		if s.writes != start || s.downloads != 0 {
			t.Fatal("scope change triggered transfer")
		}
	}
	f := s.files[parent.ID]
	f.Parents = []string{"missingAncestor"}
	s.files[parent.ID] = f
	_, _, err = c.Download(ctx, item.ID)
	want(t, err, ErrMissing)
	if s.downloads != 0 {
		t.Fatal("orphaned file downloaded")
	}
}
func TestRequestLimitsAndSession(t *testing.T) {
	ctx := context.Background()
	s := newFixture(t)
	c := s.client("sub", "account", "org", "Name")
	for _, name := range []string{".", "..", " /a", "a/b", "x\\y", "a\nb", strings.Repeat("n", 401)} {
		_, err := c.CreateFolder(ctx, "", name)
		want(t, err, ErrInvalid)
	}
	for _, mime := range []string{"application/json", "image/svg+xml", "text/html", "video/mp4", "audio/mpeg"} {
		_, err := c.Upload(ctx, "", "copy", mime, []byte("invalid content"))
		want(t, err, ErrInvalid)
	}
	_, err := c.Upload(ctx, "", "large.json", "application/json", make([]byte, (16<<20)+1))
	want(t, err, ErrTooLarge)
	if len(s.files) != 0 {
		t.Fatal("invalid request changed Drive")
	}
	s.location = "https://other.invalid/upload/drive/v3/files?uploadType=resumable&upload_id=unsafe"
	_, err = c.Upload(ctx, "", "copy.json", "application/json", snapshot)
	want(t, err, ErrUnavailable)
	if len(s.blobs) != 0 {
		t.Fatal("untrusted session used")
	}
}

func TestPrivatePagesAndUntrustedMetadata(t *testing.T) {
	ctx := context.Background()
	s := newFixture(t)
	c := s.client("provider-user", "studio-user", "org", "My client")
	private := bytes.Replace(snapshot, []byte(`"id":"cover"`), []byte(`"id":"cover","edition":"account-brand"`), 1)
	_, err := c.Upload(ctx, "", "private.json", "application/json", private)
	want(t, err, ErrDenied)
	extra := bytes.Replace(snapshot, []byte(`"id":"draft"`), []byte(`"id":"draft","token":"unexpected"`), 1)
	_, err = c.Upload(ctx, "", "unexpected.json", "application/json", extra)
	want(t, err, ErrInvalid)
	if len(s.files) != 0 {
		t.Fatal("private or malformed document triggered Drive write")
	}
	item, err := c.Upload(ctx, "", "visible.json", "application/json", snapshot)
	check(t, err)
	for _, f := range s.files {
		for key, value := range f.Props {
			switch key {
			case "ssScope", "ssDigest":
				if !digestID.MatchString(value) {
					t.Fatal("unexpected raw app property")
				}
			case "ssKind", "ssMime":
			default:
				t.Fatal("unknown app property")
			}
			if strings.Contains(value, c.token) {
				t.Fatal("unexpected credential in app property")
			}
		}
	}
	f := s.files[item.ID]
	f.Props["ssMime"] = "video/mp4"
	_, _, err = c.Download(ctx, item.ID)
	want(t, err, ErrDenied)
	f.Props["ssMime"] = f.Mime
	f.Props["unexpected"] = "undeclared"
	_, _, err = c.Download(ctx, item.ID)
	want(t, err, ErrDenied)
	delete(f.Props, "unexpected")
	if s.downloads != 0 {
		t.Fatal("untrusted metadata caused a file fetch")
	}
	// Simulate a matching checksum from an older client that allowed private pages.
	s.blobs[item.ID] = private
	f.Size = int64(len(private))
	f.Sum = digest(private)
	f.Props["ssDigest"] = f.Sum
	s.files[item.ID] = f
	_, b, err := c.Download(ctx, item.ID)
	want(t, err, ErrDenied)
	if b != nil {
		t.Fatal("private bytes returned")
	}
}

func TestListHeadroom(t *testing.T) {
	rows := make([]file, 1500)
	rows[0] = file{ID: "keep", Name: "Existing"}
	for _, tc := range []struct {
		label, except string
		expected      error
	}{
		{"New", "", ErrTooLarge},
		{"Move here", "elsewhere", ErrTooLarge},
		{"Rename", "keep", nil},
		{"Existing", "keep", nil},
		{"existing", "other", ErrConflict},
	} {
		if err := roomForEntry(rows, tc.label, tc.except); !errors.Is(err, tc.expected) {
			t.Fatalf("%q %q: got %v, want %v", tc.label, tc.except, err, tc.expected)
		}
	}
	check(t, roomForEntry(rows[:1499], "One more", ""))
}
