package packmedia

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"slices"
	"sync"

	"github.com/elcomware/social-studio/internal/plans"
)

type store struct {
	db        *sql.DB
	dir       string
	decisions plans.Source
	free      func(string) int64
	mu        sync.Mutex
	packs     map[string]*release
	invalid   bool
}

type mediaItem struct {
	item
	Received  int64  `json:"received"`
	Installed bool   `json:"installed"`
	Pending   bool   `json:"pending,omitempty"`
	Pinned    string `json:"pinned,omitempty"`
}
type listing struct {
	manifest
	Items    []mediaItem `json:"items"`
	Revision string      `json:"revision"`
	CanUse   bool        `json:"canUse"`
	Archived bool        `json:"archived"`
}
type inventory struct {
	Packs     []listing `json:"packs"`
	Available int64     `json:"available"`
	Invalid   bool      `json:"invalid"`
}

type action struct {
	Revision string   `json:"revision"`
	Items    []string `json:"items"`
	Project  string   `json:"project,omitempty"`
	Offset   int64    `json:"offset,omitempty"`
}

var errPinned = errors.New("pinned")
var errSpace = errors.New("space")
var errIncomplete = errors.New("incomplete")
var errAccess = errors.New("access")

// A profile owns both its index and its immutable binary files. A file can
// be used only after the entire requested selection has committed in SQLite.
func newStore(db *sql.DB, dir string, source plans.Source) (*store, error) {
	_, err := db.Exec(`CREATE TABLE IF NOT EXISTS media_releases(revision TEXT PRIMARY KEY, metadata BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS media_installed(revision TEXT NOT NULL,item TEXT NOT NULL, PRIMARY KEY(revision,item));
 CREATE TABLE IF NOT EXISTS media_pending(revision TEXT NOT NULL,item TEXT NOT NULL, PRIMARY KEY(revision,item));
 CREATE TABLE IF NOT EXISTS media_usage(revision TEXT NOT NULL,item TEXT NOT NULL,project TEXT NOT NULL, PRIMARY KEY(revision,item,project));
 CREATE TRIGGER IF NOT EXISTS remove_media_pins AFTER DELETE ON projects
 BEGIN DELETE FROM media_usage WHERE project=OLD.id; END;`)
	if err != nil {
		return nil, err
	}
	return &store{db: db, dir: filepath.Join(dir, "pack-originals"), decisions: source, free: available}, nil
}

func (s *store) initialize() error {
	if s.packs != nil {
		return nil
	}
	if err := os.MkdirAll(s.dir, 0700); err != nil {
		return err
	}
	info, err := os.Lstat(s.dir)
	if err != nil || !info.IsDir() {
		return errInvalid
	}
	m := paperRelease()
	packs := map[string]*release{m.revision: m}
	extra, invalid := optionalReleases()
	for _, p := range extra {
		packs[p.revision] = p
	}
	// Preserve the storage controls for earlier versions, even if the operator
	// removed a catalogue or the current release failed validation. These rows
	// have no reader or access grant and can never grant new use.
	rows, err := s.db.Query("SELECT revision,metadata FROM media_releases")
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var key string
		var meta []byte
		if err := rows.Scan(&key, &meta); err != nil {
			return err
		}
		if packs[key] != nil {
			continue
		}
		var old manifest
		if digest(key) && json.Unmarshal(meta, &old) == nil && old.valid() {
			packs[key] = &release{manifest: old, revision: key}
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	s.packs, s.invalid = packs, invalid
	return nil
}
func (s *store) allowed(p *release, rules plans.Rules) bool {
	if p.read == nil {
		return false
	}
	if p.PurchaseOnly {
		release := plans.PackRelease{ID: p.ID, Version: p.Version, Revision: p.revision}
		return release.Valid() && rules[release.GrantKey(p.Rule)] == 1
	}
	return p.ID == "studio-paper" || rules[p.Rule] == 1
}
func (s *store) rules(ctx context.Context) plans.Rules {
	if s.decisions != nil {
		return s.decisions(ctx)
	}
	return nil
}
func (s *store) path(p *release, a item) string { return filepath.Join(s.dir, p.revision+"-"+a.Digest) }
func (s *store) received(p *release, a item) (int64, error) {
	f, e := os.Lstat(s.path(p, a))
	if errors.Is(e, os.ErrNotExist) {
		return 0, nil
	}
	if e != nil {
		return 0, e
	}
	if !f.Mode().IsRegular() {
		return 0, errInvalid
	}
	return f.Size(), nil
}
func (s *store) status(p *release) (map[string]mediaItem, error) {
	result := make(map[string]mediaItem)
	rows, err := s.db.Query(`SELECT i.item,COALESCE((SELECT min(p.name) FROM media_usage u JOIN projects p ON p.id=u.project WHERE u.item=i.item AND u.revision=i.revision),'') FROM media_installed i WHERE i.revision=?`, p.revision)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	pins := map[string]string{}
	for rows.Next() {
		var id, name string
		if err := rows.Scan(&id, &name); err != nil {
			return nil, err
		}
		pins[id] = name
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	pending := map[string]bool{}
	paused, err := s.db.Query("SELECT item FROM media_pending WHERE revision=?", p.revision)
	if err != nil {
		return nil, err
	}
	defer paused.Close()
	for paused.Next() {
		var id string
		if err := paused.Scan(&id); err != nil {
			return nil, err
		}
		pending[id] = true
	}
	if err := paused.Err(); err != nil {
		return nil, err
	}
	for _, a := range p.Items {
		n, e := s.received(p, a)
		if e != nil {
			return nil, e
		}
		title, ok := pins[a.ID]
		// A previous installation can still carry project pins during repair.
		// Its replacement must commit before the new original is usable.
		installed := ok && n == a.Bytes && !pending[a.ID]
		result[a.ID] = mediaItem{item: a, Received: n, Installed: installed, Pending: pending[a.ID], Pinned: title}
	}
	return result, nil
}
func (s *store) catalogue(rules plans.Rules) (inventory, error) {
	data := inventory{Available: s.free(s.dir), Invalid: s.invalid}
	for _, p := range s.packs {
		entry := listing{manifest: p.manifest, Revision: p.revision, CanUse: s.allowed(p, rules), Archived: p.read == nil}
		installed, err := s.status(p)
		if err != nil {
			return inventory{}, err
		}
		some := false
		for _, a := range p.Items {
			it := installed[a.ID]
			entry.Items = append(entry.Items, it)
			some = some || it.Received > 0
		}
		if !entry.Archived || some {
			data.Packs = append(data.Packs, entry)
		}
	}
	slices.SortFunc(data.Packs, func(a, b listing) int {
		if a.Archived != b.Archived {
			if a.Archived {
				return 1
			}
			return -1
		}
		if a.ID == b.ID {
			return b.Version - a.Version
		}
		if a.ID == "studio-paper" || b.ID != "studio-paper" && a.ID < b.ID {
			return -1
		}
		return 1
	})
	return data, nil
}

func (p *release) selectItems(ids []string, dependencies bool) ([]item, error) {
	if len(ids) == 0 || len(ids) > len(p.Items) {
		return nil, errInvalid
	}
	chosen := map[string]bool{}
	for _, id := range ids {
		if chosen[id] {
			return nil, errInvalid
		}
		chosen[id] = true
	}
	var out []item
	for i := len(p.Items) - 1; i >= 0; i-- {
		a := p.Items[i]
		if !chosen[a.ID] {
			continue
		}
		out = append(out, a)
		delete(chosen, a.ID)
		if dependencies {
			for _, id := range a.Requires {
				chosen[id] = true
			}
		}
	}
	if len(chosen) != 0 {
		return nil, errInvalid
	}
	slices.Reverse(out)
	return out, nil
}

// Discard only an invalid local original. Leave the signed source, the
// saved project and its usage records intact for an explicit retry.
func (s *store) discardDamaged(p *release, a item) error {
	if err := os.Remove(s.path(p, a)); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return errInvalid
}

func (s *store) validate(p *release, a item) error {
	n, err := s.received(p, a)
	if err != nil || n != a.Bytes {
		return errIncomplete
	}
	b, err := os.ReadFile(s.path(p, a))
	if err != nil {
		return err
	}
	if hash(b) != a.Digest || !validData(a.Mime, b, false) {
		return s.discardDamaged(p, a)
	}
	return nil
}

// Persist the whole selection before the first byte, including later files
// with no bytes yet. A retry always requires a new explicit user action.
func (s *store) rememberSelection(ctx context.Context, p *release, items []item, status map[string]mediaItem) error {
	var missing []string
	for _, a := range items {
		if x := status[a.ID]; !x.Installed && !x.Pending {
			missing = append(missing, a.ID)
		}
	}
	if len(missing) == 0 {
		return nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	metadata, _ := json.Marshal(p.manifest)
	if _, err = tx.Exec("INSERT OR IGNORE INTO media_releases VALUES(?,?)", p.revision, metadata); err != nil {
		return err
	}
	for _, id := range missing {
		if _, err = tx.Exec("INSERT OR IGNORE INTO media_pending VALUES(?,?)", p.revision, id); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// At most one chunk per request. A pause or process exit leaves the exact
// byte offset on disk. A different signed release cannot resume those bytes.
func (s *store) step(ctx context.Context, p *release, items []item) (bool, int64, error) {
	status, err := s.status(p)
	if err != nil {
		return false, 0, err
	}
	var need int64
	var next *item
	for i := range items {
		a := items[i]
		x := status[a.ID]
		if x.Installed {
			continue
		}
		if x.Received > a.Bytes {
			return false, 0, s.discardDamaged(p, a)
		}
		need += a.Bytes - x.Received
		if x.Received < a.Bytes && next == nil {
			next = &items[i]
		}
	}
	if free := s.free(s.dir); free >= 0 && need > free {
		return false, 0, errSpace
	}
	if err := s.rememberSelection(ctx, p, items, status); err != nil {
		return false, 0, err
	}
	if next != nil {
		a := *next
		offset := status[a.ID].Received
		size := min(int64(partSize), a.Bytes-offset)
		block, err := p.read(a, false, offset, size)
		if err != nil || int64(len(block)) != size {
			return false, 0, errIncomplete
		}
		if ctx.Err() != nil {
			return false, 0, ctx.Err()
		}
		f, err := os.OpenFile(s.path(p, a), os.O_WRONLY|os.O_CREATE, 0600)
		if err != nil {
			return false, 0, err
		}
		_, err = f.WriteAt(block, offset)
		if err == nil {
			err = f.Sync()
		}
		closeErr := f.Close()
		if err != nil {
			return false, 0, err
		}
		if closeErr != nil {
			return false, 0, closeErr
		}
		if need > size {
			return false, size, nil
		}
	}
	for _, a := range items {
		if err := s.validate(p, a); err != nil {
			return false, 0, err
		}
	}
	if p.ID != "studio-paper" && !s.allowed(p, s.rules(ctx)) {
		return false, 0, errAccess
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, 0, err
	}
	defer tx.Rollback()
	for _, a := range items {
		if _, err = tx.Exec("DELETE FROM media_pending WHERE revision=? AND item=?", p.revision, a.ID); err != nil {
			return false, 0, err
		}
		if _, err = tx.Exec("INSERT OR IGNORE INTO media_installed VALUES(?,?)", p.revision, a.ID); err != nil {
			return false, 0, err
		}
	}
	if err := tx.Commit(); err != nil {
		return false, 0, err
	}
	return true, need, nil
}

// The editor stores a permitted copy. Keep an extra pin while the saved
// project is present, including all dependencies, even if its name changes.
func (s *store) use(p *release, a item, project string, offset int64) ([]byte, error) {
	status, err := s.status(p)
	if err != nil {
		return nil, err
	}
	deps, err := p.selectItems([]string{a.ID}, true)
	if err != nil {
		return nil, err
	}
	if offset < 0 || offset >= a.Bytes || offset%partSize != 0 {
		return nil, errInvalid
	}
	for _, it := range deps {
		if !status[it.ID].Installed {
			return nil, errIncomplete
		}
		if offset == 0 {
			if err = s.validate(p, it); err != nil {
				return nil, err
			}
			if _, err = s.db.Exec("INSERT OR IGNORE INTO media_usage VALUES(?,?,?)", p.revision, it.ID, project); err != nil {
				return nil, err
			}
		}
	}
	file, err := os.Open(s.path(p, a))
	if err != nil {
		return nil, err
	}
	defer file.Close()
	return io.ReadAll(io.NewSectionReader(file, offset, partSize))
}

func (s *store) remove(p *release, items []item) (int64, error) {
	states, err := s.status(p)
	if err != nil {
		return 0, err
	}
	selected := map[string]bool{}
	for _, a := range items {
		if states[a.ID].Pinned != "" {
			return 0, errPinned
		}
		selected[a.ID] = true
	}
	for _, a := range p.Items {
		if selected[a.ID] || !states[a.ID].Installed {
			continue
		}
		for _, dep := range a.Requires {
			if selected[dep] {
				return 0, errPinned
			}
		}
	}
	var freed int64
	for _, a := range items {
		if n := states[a.ID].Received; n != 0 {
			if err := os.Remove(s.path(p, a)); err != nil {
				return freed, err
			}
			freed += n
		}
		if _, err := s.db.Exec("DELETE FROM media_pending WHERE revision=? AND item=?", p.revision, a.ID); err != nil {
			return freed, err
		}
		if _, err := s.db.Exec("DELETE FROM media_installed WHERE revision=? AND item=?", p.revision, a.ID); err != nil {
			return freed, err
		}
		if _, err := s.db.Exec("DELETE FROM media_usage WHERE revision=? AND item=?", p.revision, a.ID); err != nil {
			return freed, err
		}
	}
	return freed, nil
}
