package accountbridge

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/elcomware/verso/internal/domain/articles"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

// The pending workspace is never an organisation, a selected workspace, or
// a generic proxy. Only declared new local resources may be staged. Browser
// media has a separate explicit pending-target transaction; commit is called
// only after that transaction succeeds.
const restoreMarker = ".verso-pending-restore"
const maxRestoreBytes = 256 << 20

var restoreDigest = regexp.MustCompile("^[a-f0-9]{64}$")

type restoreResource struct {
	ID   string `json:"id"`
	Kind string `json:"kind"`
}
type restoreStart struct {
	Name     string            `json:"name"`
	Locale   string            `json:"locale"`
	Zone     string            `json:"zone"`
	Manifest string            `json:"manifest"`
	Projects []restoreResource `json:"projects"`
	Brand    *bool             `json:"brand"`
}
type pendingLocalRestore struct {
	root, id, token, generation, manifest string
	name, locale, zone                    string
	expiry                                time.Time
	expected                              map[string]string
	written                               map[string][32]byte
	bytes                                 int64
	api                                   http.Handler
	stop                                  func()
}

func (p *pendingLocalRestore) close() {
	if p.stop != nil {
		p.stop()
		p.stop = nil
	}
}
func (b *bridge) canLocalRestore() bool {
	return b.config.LocalRestore && b.active != nil && b.localEnabled() && (b.active.localOrg == nil || !b.active.localOrg.Guest)
}
func restoreDir(root, id string, staged bool) string {
	if staged {
		id = ".restore-" + id
	}
	return filepath.Join(root, "clients", id)
}
func restoreParent(root string, create bool) error {
	path := filepath.Join(root, "clients")
	if create {
		if err := os.MkdirAll(path, 0700); err != nil {
			return err
		}
	}
	st, err := os.Lstat(path)
	if os.IsNotExist(err) && !create {
		return nil
	}
	if err != nil {
		return err
	}
	if !st.IsDir() || st.Mode().Perm()&0022 != 0 {
		return errors.New("invalid restore parent")
	}
	return nil
}
func ownsRestoreDir(path, id string) bool {
	st, err := os.Lstat(path)
	if err != nil || !st.IsDir() {
		return false
	}
	marker := filepath.Join(path, restoreMarker)
	st, err = os.Lstat(marker)
	if err != nil || !st.Mode().IsRegular() || st.Size() != int64(len(id)) {
		return false
	}
	raw, err := os.ReadFile(marker)
	return err == nil && string(raw) == id
}

// A journal identifies an unpublished directory, and the internal marker
// proves it was allocated by this restore even across a rename/crash. An
// existing registered workspace must never be deleted, even with a stale
// journal entry or an unexpected directory collision.
func removeRestoreReservation(db *sql.DB, root, id string) error {
	if !validID.MatchString(id) {
		return errors.New("invalid restore reservation")
	}
	if err := restoreParent(root, false); err != nil {
		return err
	}
	var exists int
	if err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM clients WHERE id=?)", id).Scan(&exists); err != nil {
		return err
	}
	stage := restoreDir(root, id, true)
	if ownsRestoreDir(stage, id) {
		if err := os.RemoveAll(stage); err != nil {
			return err
		}
	} else {
		// A crash before writing the marker may leave an empty exclusive stage.
		// Never recursively delete an unmarked path.
		if err := os.Remove(stage); err != nil && !os.IsNotExist(err) { /* Unrelated path remains untouched. */
		}
	}
	final := restoreDir(root, id, false)
	if exists == 0 && ownsRestoreDir(final, id) {
		if err := os.RemoveAll(final); err != nil {
			return err
		}
	}
	_, err := db.Exec("DELETE FROM pending_local_restore WHERE id=?", id)
	return err
}
func (b *bridge) abandonRestore() error {
	p := b.restore
	if p == nil {
		return nil
	}
	p.close()
	b.restore = nil
	db, err := localDB(p.root)
	if err != nil {
		return err
	}
	defer db.Close()
	return removeRestoreReservation(db, p.root, p.id)
}
func (b *bridge) reapLocalRestores(db *sql.DB, root string) error {
	p := b.restore
	if p != nil && (p.root != root || p.generation != b.active.generation || !time.Now().Before(p.expiry)) {
		if p.root == root {
			p.close()
			b.restore = nil
			if err := removeRestoreReservation(db, root, p.id); err != nil {
				return err
			}
		} else if err := b.abandonRestore(); err != nil {
			return err
		}
	}
	rows, err := db.Query("SELECT id FROM pending_local_restore")
	if err != nil {
		return err
	}
	var stale []string
	for rows.Next() {
		var id string
		if err = rows.Scan(&id); err != nil {
			rows.Close()
			return err
		}
		if b.restore == nil || b.restore.id != id || b.restore.root != root {
			stale = append(stale, id)
		}
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return err
	}
	for _, id := range stale {
		if err = removeRestoreReservation(db, root, id); err != nil {
			return err
		}
	}
	return nil
}
func readRestoreBody(w http.ResponseWriter, r *http.Request, limit int64) ([]byte, error) {
	kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if kind != "application/json" {
		return nil, errors.New("restore needs JSON")
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, limit))
	if err != nil || !utf8.Valid(raw) {
		return nil, errors.New("invalid restore bytes")
	}
	return raw, nil
}
func restoreDecode(raw []byte, value any) bool {
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	return d.Decode(value) == nil && d.Decode(new(any)) == io.EOF
}
func randomRestoreID() (string, error) {
	var raw [16]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(raw[:]), nil
}
func (b *bridge) beginLocalRestore(w http.ResponseWriter, r *http.Request, db *sql.DB, root string) {
	if b.restore != nil {
		fail(w, 409)
		return
	}
	raw, err := readRestoreBody(w, r, 65536)
	var in restoreStart
	if err != nil || !restoreDecode(raw, &in) || in.Brand == nil || in.Projects == nil || len(in.Projects) > 256 || !restoreDigest.MatchString(in.Manifest) {
		fail(w, 400)
		return
	}
	o := localSpace{Organisation: projectsync.Organisation{Name: in.Name, Locale: in.Locale, Zone: in.Zone}}
	if !validLocal(&o) {
		fail(w, 400)
		return
	}
	expected := map[string]string{}
	ids := map[string]bool{}
	for _, item := range in.Projects {
		validResourceID := validID.MatchString(item.ID)
		if item.Kind == "article" || item.Kind == "book" {
			validResourceID = validResourceID || strings.HasPrefix(item.ID, "v-") && validID.MatchString(strings.TrimPrefix(item.ID, "v-"))
		}
		if !validResourceID || ids[item.ID] || (item.Kind != "visual" && item.Kind != "article" && item.Kind != "book") {
			fail(w, 400)
			return
		}
		ids[item.ID] = true
		prefix := "article/"
		if item.Kind == "visual" {
			prefix = "project/"
		}
		expected[prefix+item.ID] = item.Kind
	}
	if *in.Brand {
		expected["brand"] = "brand"
	}
	var occupied int
	if err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM clients WHERE name=? COLLATE NOCASE)", in.Name).Scan(&occupied); err != nil {
		fail(w, 500)
		return
	}
	if occupied != 0 {
		fail(w, 409)
		return
	}
	id, err := randomRestoreID()
	if err != nil {
		fail(w, 500)
		return
	}
	token, err := randomRestoreID()
	if err != nil {
		fail(w, 500)
		return
	}
	token2, err := randomRestoreID()
	if err != nil {
		fail(w, 500)
		return
	}
	if err = restoreParent(root, true); err != nil {
		fail(w, 500)
		return
	}
	stage, final := restoreDir(root, id, true), restoreDir(root, id, false)
	for _, path := range []string{stage, final} {
		if _, err = os.Lstat(path); !os.IsNotExist(err) {
			fail(w, 409)
			return
		}
	}
	if _, err = db.Exec("INSERT INTO pending_local_restore(id) VALUES(?)", id); err != nil {
		fail(w, 500)
		return
	}
	failed := true
	defer func() {
		if failed {
			_ = removeRestoreReservation(db, root, id)
		}
	}()
	if err = os.Mkdir(stage, 0700); err != nil {
		fail(w, 500)
		return
	}
	marker, err := os.OpenFile(filepath.Join(stage, restoreMarker), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		fail(w, 500)
		return
	}
	_, err = marker.WriteString(id)
	if err == nil {
		err = marker.Sync()
	}
	closeErr := marker.Close()
	if err != nil || closeErr != nil {
		_ = os.Remove(filepath.Join(stage, restoreMarker))
		_ = os.Remove(stage)
		fail(w, 500)
		return
	}
	var rules plans.Source
	if b.device == nil {
		rules = b.remote.decisionsFor(session{}, false, "", b.config.Build)
	} else {
		rules = b.config.deviceRules(b.device.profile)
	}
	api, stop, err := b.config.Open(stage, false, rules, nil)
	if err != nil || api == nil || stop == nil {
		if stop != nil {
			stop()
		}
		fail(w, 500)
		return
	}
	b.restore = &pendingLocalRestore{root: root, id: id, token: token + token2, generation: b.active.generation, manifest: in.Manifest,
		name: in.Name, locale: in.Locale, zone: in.Zone, expiry: time.Now().Add(30 * time.Minute), expected: expected, written: map[string][32]byte{}, api: api, stop: stop}
	failed = false
	reply(w, 200, map[string]string{"id": id, "token": b.restore.token})
}

type stageResponse struct {
	header http.Header
	code   int
	bytes  bytes.Buffer
}

func (w *stageResponse) Header() http.Header { return w.header }
func (w *stageResponse) WriteHeader(code int) {
	if w.code == 0 {
		w.code = code
	}
}
func (w *stageResponse) Write(raw []byte) (int, error) {
	if w.code == 0 {
		w.code = 200
	}
	if w.bytes.Len()+len(raw) > 16<<20 {
		return 0, errors.New("restore receipt too large")
	}
	return w.bytes.Write(raw)
}
func stageResource(w http.ResponseWriter, r *http.Request, p *pendingLocalRestore, path string) {
	kind, ok := p.expected[path]
	if !ok {
		fail(w, 403)
		return
	}
	limit := int64(project.MaxBytes)
	if kind == "article" || kind == "book" {
		limit = 8 << 20
	}
	raw, err := readRestoreBody(w, r, limit)
	if err != nil {
		fail(w, 400)
		return
	}
	sum := sha256.Sum256(raw)
	if old, done := p.written[path]; done {
		if old != sum {
			fail(w, 409)
			return
		}
		reply(w, 200, map[string]bool{"received": true})
		return
	}
	if p.bytes+int64(len(raw)) > maxRestoreBytes {
		fail(w, 413)
		return
	}
	var route, id string
	switch kind {
	case "visual":
		id = strings.TrimPrefix(path, "project/")
		var doc project.Project
		if !restoreDecode(raw, &doc) || doc.ID != id || doc.Revision != 0 || doc.PrivateOwner() {
			fail(w, 400)
			return
		}
		for _, page := range doc.Pages {
			if page.Edition == "account-brand" {
				fail(w, 400)
				return
			}
		}
		route = "/api/projects/" + id
	case "article", "book":
		id = strings.TrimPrefix(path, "article/")
		var doc articles.Article
		if !restoreDecode(raw, &doc) || doc.ID != id || doc.Revision != 0 || doc.Kind != kind && !(kind == "article" && doc.Kind == "") ||
			doc.Site != "" || doc.CMS != "manual" || doc.ScheduledAt != "" || doc.Status != "draft" || doc.By != "" || doc.Receipt != "" {
			fail(w, 400)
			return
		}
		route = "/api/articles/" + id
	case "brand":
		var v struct {
			Brand json.RawMessage   `json:"brand"`
			Packs []json.RawMessage `json:"packs"`
		}
		if !restoreDecode(raw, &v) || len(v.Brand) == 0 || bytes.Equal(v.Brand, []byte("null")) || v.Packs == nil || len(v.Packs) != 0 {
			fail(w, 400)
			return
		}
		route = "/api/kits"
	default:
		fail(w, 403)
		return
	}
	// Fixed typed routes only. Strip outer headers/cookies and query. This stage
	// has its own unconnected policy and data store, not the active host.
	req := r.Clone(r.Context())
	req.URL.Path = route
	req.URL.RawPath = ""
	req.URL.RawQuery = ""
	req.RequestURI = route
	req.Header = make(http.Header)
	req.Header.Set("Content-Type", "application/json")
	req.Body = io.NopCloser(bytes.NewReader(raw))
	req.ContentLength = int64(len(raw))
	rec := &stageResponse{header: make(http.Header)}
	p.api.ServeHTTP(rec, req)
	if rec.code != 200 {
		code := rec.code
		if code != 400 && code != 403 && code != 409 && code != 413 {
			code = 500
		}
		fail(w, code)
		return
	}
	if id != "" {
		var receipt struct {
			ID       string `json:"id"`
			Revision int64  `json:"revision"`
			Status   string `json:"status"`
		}
		if json.Unmarshal(rec.bytes.Bytes(), &receipt) != nil || receipt.ID != id || receipt.Revision != 1 ||
			(kind != "visual" && receipt.Status != "draft") {
			fail(w, 500)
			return
		}
	}
	p.written[path] = sum
	p.bytes += int64(len(raw))
	reply(w, 200, map[string]bool{"received": true})
}

// Flush the parent directory before publishing its SQLite directory row on
// platforms supporting directory sync. Windows rename/OS durability remains a
// separate native verification gate; never silently claim a hardware test.
func syncRestoreDirectory(path string) error {
	if runtime.GOOS == "windows" {
		return nil
	}
	dir, err := os.Open(path)
	if err != nil {
		return err
	}
	defer dir.Close()
	return dir.Sync()
}

func (b *bridge) commitLocalRestore(w http.ResponseWriter, r *http.Request, db *sql.DB, p *pendingLocalRestore) {
	raw, err := readRestoreBody(w, r, 4096)
	var in struct {
		Manifest string `json:"manifest"`
		Confirm  bool   `json:"confirm"`
	}
	if err != nil || !restoreDecode(raw, &in) || !in.Confirm || in.Manifest != p.manifest {
		fail(w, 400)
		return
	}
	if len(p.written) != len(p.expected) {
		fail(w, 409)
		return
	}
	stage, final := restoreDir(p.root, p.id, true), restoreDir(p.root, p.id, false)
	if !ownsRestoreDir(stage, p.id) {
		fail(w, 500)
		return
	}
	if _, err = os.Lstat(final); !os.IsNotExist(err) {
		fail(w, 409)
		return
	}
	p.close()
	b.restore = nil
	failed := true
	defer func() {
		if failed {
			_ = removeRestoreReservation(db, p.root, p.id)
		}
	}()
	if err = os.Rename(stage, final); err != nil {
		fail(w, 500)
		return
	}
	if err = syncRestoreDirectory(filepath.Dir(final)); err != nil {
		fail(w, 500)
		return
	}
	tx, err := db.BeginTx(r.Context(), nil)
	if err != nil {
		fail(w, 500)
		return
	}
	defer tx.Rollback()
	result, err := tx.Exec("INSERT OR IGNORE INTO clients(id,name,language,zone) VALUES(?,?,?,?)", p.id, p.name, p.locale, p.zone)
	if err != nil {
		fail(w, 500)
		return
	}
	if n, e := result.RowsAffected(); e != nil || n != 1 {
		fail(w, 409)
		return
	}
	if _, err = tx.Exec("DELETE FROM pending_local_restore WHERE id=?", p.id); err != nil {
		fail(w, 500)
		return
	}
	if err = tx.Commit(); err != nil {
		fail(w, 500)
		return
	}
	failed = false
	_ = os.Remove(filepath.Join(final, restoreMarker))
	reply(w, 200, map[string]string{"id": p.id})
}
func (b *bridge) localRestore(w http.ResponseWriter, r *http.Request, db *sql.DB, root, path string) {
	if !b.canLocalRestore() {
		fail(w, 404)
		return
	}
	if path == "begin" && r.Method == "POST" {
		b.beginLocalRestore(w, r, db, root)
		return
	}
	p := b.restore
	if p == nil || p.root != root || p.generation != b.active.generation || !time.Now().Before(p.expiry) ||
		subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Studio-Restore")), []byte(p.token)) != 1 {
		fail(w, 403)
		return
	}
	if path == "abort" && r.Method == "POST" {
		raw, err := readRestoreBody(w, r, 1024)
		var empty struct{}
		if err != nil || !restoreDecode(raw, &empty) {
			fail(w, 400)
			return
		}
		p.close()
		b.restore = nil
		if err = removeRestoreReservation(db, root, p.id); err != nil {
			fail(w, 500)
			return
		}
		reply(w, 200, map[string]bool{"ok": true})
		return
	}
	if path == "commit" && r.Method == "POST" {
		b.commitLocalRestore(w, r, db, p)
		return
	}
	if r.Method != "PUT" {
		fail(w, 403)
		return
	}
	stageResource(w, r, p, path)
}
