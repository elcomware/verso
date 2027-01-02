package accountbridge

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
	_ "time/tzdata"
	"unicode/utf8"

	"github.com/elcomware/verso/internal/domain/plans"
	features "github.com/elcomware/verso/internal/infrastructure/release"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

// Local organisations are separate data stores, never team memberships. The
// directory belongs to the installation's guest or verified device profile.
// Names, emails and remote organisation IDs cannot select a filesystem path.
const localPrefix = "/api/account/local-spaces"
const localIndex = "local-workspaces.db"
const personal = "personal"

type localSpace struct {
	projectsync.Organisation
	Guest bool `json:"guest,omitempty"`
}

func (b *bridge) localEnabled() bool {
	return b.config.Features.Enabled(features.Teams) && b.active.Token == ""
}

func (b *bridge) localHeader(w http.ResponseWriter) {
	v := personal
	if org := b.active.localOrg; org != nil {
		// This header accompanies both direct licensing and guest billing
		// without changing either service's response or granting any rights.
		data, _ := json.Marshal(org)
		v = url.PathEscape(string(data))
	}
	w.Header().Set("X-Studio-Local", v)
	if b.canLocalRestore() {
		w.Header().Set("X-Studio-Local-Restore", "available")
	}
}

func profileRoot(base string, p deviceProfile) string {
	if p.ID != "" {
		return filepath.Join(base, "google-profiles", p.ID)
	}
	return base
}

func spaceRoot(root string, o *localSpace) string {
	if o == nil {
		return root
	}
	return filepath.Join(root, "clients", o.ID)
}

func localDB(dir string) (*sql.DB, error) {
	path := filepath.Join(dir, localIndex)
	f, err := os.OpenFile(path, os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return nil, err
	}
	if err = f.Close(); err != nil {
		return nil, err
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`CREATE TABLE IF NOT EXISTS clients(
		id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, language TEXT NOT NULL, zone TEXT NOT NULL);
		CREATE TABLE IF NOT EXISTS guest_slot(slot INTEGER PRIMARY KEY CHECK(slot=1), id TEXT NOT NULL UNIQUE REFERENCES clients(id) ON DELETE CASCADE);
		CREATE TABLE IF NOT EXISTS selected(slot INTEGER PRIMARY KEY CHECK(slot=1), id TEXT NOT NULL);
		CREATE TABLE IF NOT EXISTS pending_local_restore(id TEXT PRIMARY KEY)`)
	if err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

func validLocal(o *localSpace) bool {
	if !validDisplay(o.Name) || utf8.RuneCountInString(o.Name) > 80 ||
		(o.Locale != "en" && o.Locale != "fr") || !validDisplay(o.Zone) || o.Zone == "Local" || len(o.Zone) > 64 {
		return false
	}
	_, err := time.LoadLocation(o.Zone)
	return err == nil
}

func getClient(db *sql.DB, id string) (*localSpace, error) {
	if id == personal {
		return nil, nil
	}
	if !validID.MatchString(id) {
		return nil, errors.New("invalid local workspace ID")
	}
	o := &localSpace{Organisation: projectsync.Organisation{ID: id, Role: "owner"}}
	if err := db.QueryRow("SELECT name,language,zone,EXISTS(SELECT 1 FROM guest_slot WHERE id=clients.id) FROM clients WHERE id=?", id).Scan(&o.Name, &o.Locale, &o.Zone, &o.Guest); err != nil {
		return nil, err
	}
	if !validLocal(o) {
		return nil, errors.New("invalid local workspace")
	}
	return o, nil
}

func (b *bridge) restoredClient(root string) (*localSpace, error) {
	if !b.config.Features.Enabled(features.Teams) {
		return nil, nil
	}
	if _, err := os.Stat(filepath.Join(root, localIndex)); errors.Is(err, os.ErrNotExist) {
		return nil, nil
	} else if err != nil {
		return nil, err
	}
	db, err := localDB(root)
	if err != nil {
		return nil, err
	}
	defer db.Close()
	var id string
	err = db.QueryRow("SELECT id FROM selected WHERE slot=1").Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return getClient(db, id)
}

// The generation is rotated under the same lock as login. Opening the new
// workspace and saving its selection must succeed before closing the old one.
func (b *bridge) enterLocal(db *sql.DB, root, id string) error {
	o, err := getClient(db, id)
	if err != nil {
		return err
	}
	if (o == nil && b.active.localOrg == nil) || (o != nil && b.active.localOrg != nil && o.ID == b.active.localOrg.ID) {
		return nil
	}
	var rules plans.Source
	connected := false
	if b.device == nil {
		rules = b.remote.decisionsFor(session{}, false, "", b.config.Build)
	} else {
		connected = b.device.connections && b.device.profile.ID == "" && o == nil
		rules = b.config.deviceRules(b.device.profile)
	}
	api, stop, err := b.config.Open(spaceRoot(root, o), connected, rules, nil)
	if err != nil {
		return err
	}
	if _, err = db.Exec("INSERT OR REPLACE INTO selected(slot,id) VALUES(1,?)", id); err != nil {
		stop()
		return err
	}
	if b.device != nil {
		b.device.disconnect()
	}
	_ = b.abandonRestore()
	b.active.transfer.stop()
	b.active.stop()
	b.active = &workspace{localOrg: o, generation: rand.Text(), api: api, stop: stop}
	return nil
}

func (b *bridge) localSpaces(w http.ResponseWriter, r *http.Request) {
	if !b.localEnabled() {
		http.NotFound(w, r)
		return
	}
	if r.URL.RawPath != "" || r.URL.RawQuery != "" || r.URL.ForceQuery {
		fail(w, 400)
		return
	}
	root := b.config.Directory
	if b.device != nil {
		root = profileRoot(root, b.device.profile)
	}
	db, err := localDB(root)
	if err != nil {
		fail(w, 500)
		return
	}
	defer db.Close()
	if err := b.reapLocalRestores(db, root); err != nil {
		fail(w, 500)
		return
	}
	path := strings.TrimPrefix(r.URL.Path, localPrefix)
	if strings.HasPrefix(path, "/restore/") {
		b.localRestore(w, r, db, root, strings.TrimPrefix(path, "/restore/"))
		return
	}
	out := projectsync.Directory{Organisations: []projectsync.Organisation{}}
	if r.Method == "POST" {
		kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		var in map[string]string
		if kind != "application/json" || dec.Decode(&in) != nil || dec.Decode(new(any)) != io.EOF {
			fail(w, 400)
			return
		}
		switch path {
		case "/guest", "/copy-poster":
			b.guestCommand(w, r, db, root, path, in)
			return
		case "/switch":
			if len(in) != 1 || in["id"] != personal && !validID.MatchString(in["id"]) {
				fail(w, 400)
				return
			}
			if err := b.enterLocal(db, root, in["id"]); err != nil {
				if errors.Is(err, sql.ErrNoRows) {
					fail(w, 403)
				} else {
					fail(w, 500)
				}
				return
			}
			w.Header().Set(workspaceHeader, b.active.generation)
			reply(w, 200, map[string]bool{"ok": true})
			return
		case "/create", "/update":
			create := path == "/create"
			o := localSpace{Organisation: projectsync.Organisation{ID: in["id"], Name: in["name"], Locale: in["locale"], Zone: in["zone"], Role: "owner"}}
			if !validLocal(&o) || create && len(in) != 3 || !create && (len(in) != 4 || !validID.MatchString(o.ID)) {
				fail(w, 400)
				return
			}
			var result sql.Result
			if create {
				var raw [16]byte
				rand.Read(raw[:])
				out.Created = hex.EncodeToString(raw[:])
				result, err = db.Exec("INSERT OR IGNORE INTO clients(id,name,language,zone) VALUES(?,?,?,?)", out.Created, o.Name, o.Locale, o.Zone)
			} else {
				result, err = db.Exec("UPDATE OR IGNORE clients SET name=?,language=?,zone=? WHERE id=? AND id NOT IN (SELECT id FROM guest_slot)", o.Name, o.Locale, o.Zone, o.ID)
			}
			if err != nil {
				fail(w, 500)
				return
			}
			if n, err := result.RowsAffected(); err != nil || n != 1 {
				fail(w, 409)
				return
			}
			if !create && b.active.localOrg != nil && b.active.localOrg.ID == o.ID {
				b.active.localOrg = &o
			}
		default:
			http.NotFound(w, r)
			return
		}
	} else if r.Method != "GET" || path != "" {
		http.NotFound(w, r)
		return
	}
	rows, err := db.Query("SELECT id,name,language,zone FROM clients WHERE id NOT IN (SELECT id FROM guest_slot) ORDER BY name COLLATE NOCASE")
	if err != nil {
		fail(w, 500)
		return
	}
	defer rows.Close()
	for rows.Next() {
		o := localSpace{Organisation: projectsync.Organisation{Role: "owner"}}
		if err := rows.Scan(&o.ID, &o.Name, &o.Locale, &o.Zone); err != nil || !validID.MatchString(o.ID) || !validLocal(&o) {
			fail(w, 500)
			return
		}
		out.Organisations = append(out.Organisations, o.Organisation)
	}
	if rows.Err() != nil {
		fail(w, 500)
		return
	}
	reply(w, 200, out)
}
