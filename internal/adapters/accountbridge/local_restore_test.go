package accountbridge

import (
	"encoding/json"
	"github.com/elcomware/verso/internal/adapters/httpapi"
	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/infrastructure/database"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/adapters/articles"
	"github.com/elcomware/verso/internal/adapters/kit"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

const restoredVisual = "22222222222222222222222222222222"
const restoredArticle = "v-11111111111111111111111111111111"
const restoreManifest = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const restoredDraft = `{"id":"` + restoredArticle + `","revision":0,"kind":"article","title":"Restored draft","cms":"manual","site":"","scheduledAt":"","zone":"UTC","status":"draft","blocks":[]}`
const restoredKit = `{"brand":{"name":"Recovered kit","logo":"","accent":"#248466","ink":"#262624","paper":"#FAF9F6","font":"Inter"},"packs":[]}`

func restoreInstallation(t *testing.T, root string, enabled bool) *installation {
	t.Helper()
	cfg := Config{Directory: root, Device: "linux", LocalRestore: enabled, Open: func(path string, connected bool, rules plans.Source, remote projectsync.Remote) (http.Handler, func(), error) {
		if connected || remote != nil {
			t.Fatal("restore inherited connection")
		}
		if err := os.MkdirAll(path, 0700); err != nil {
			return nil, nil, err
		}
		state, err := database.OpenWorkspace(filepath.Join(path, "state.db"))
		if err != nil {
			return nil, nil, err
		}
		db := state.DB
		m := http.NewServeMux()
		httpapi.Mount(m, application.ProjectService{Repo: state.Projects, Now: time.Now}, nil)
		m.HandleFunc("GET /api/billing", func(w http.ResponseWriter, r *http.Request) { reply(w, 200, map[string]any{"tier": "free"}) })
		if err = articles.MountPolicy(m, db, rules); err == nil {
			err = kit.Mount(m, db)
		}
		if err != nil {
			db.Close()
			return nil, nil, err
		}
		return m, func() { db.Close() }, nil
	}}
	h, stop, err := Standalone(cfg, false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(stop)
	s := &installation{t, h, stop, ""}
	s.call("GET", "billing", "", 200)
	return s
}
func restoreRequest(t *testing.T, s *installation, method, path, token, body string, want int) string {
	t.Helper()
	r := httptest.NewRequest(method, "/api/"+localAPI+"/restore/"+path, strings.NewReader(body))
	r.Header.Set(workspaceHeader, s.generation)
	r.Header.Set("Content-Type", "application/json")
	if token != "" {
		r.Header.Set("X-Studio-Restore", token)
	}
	w := httptest.NewRecorder()
	s.h.ServeHTTP(w, r)
	if w.Code != want || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("%s %s: got %d want %d: %.300s", method, path, w.Code, want, w.Body.String())
	}
	if w.Header().Get(workspaceHeader) != s.generation {
		t.Fatal("restore changed selected generation")
	}
	return w.Body.String()
}
func beginRestore(t *testing.T, s *installation, name string) (string, string) {
	t.Helper()
	body := `{"name":"` + name + `","locale":"en","zone":"UTC","manifest":"` + restoreManifest + `","projects":[{"id":"` + restoredArticle + `","kind":"article"},{"id":"` + restoredVisual + `","kind":"visual"}],"brand":true}`
	var receipt struct {
		ID    string `json:"id"`
		Token string `json:"token"`
	}
	if err := json.Unmarshal([]byte(restoreRequest(t, s, "POST", "begin", "", body, 200)), &receipt); err != nil || !validID.MatchString(receipt.ID) || len(receipt.Token) < 32 {
		t.Fatal("invalid restore stage receipt")
	}
	return receipt.ID, receipt.Token
}
func restoreVisual(t *testing.T, name string) string {
	t.Helper()
	doc := project.Project{ID: restoredVisual, Schema: 2, Name: name, Locale: "en", Format: "portrait", Pages: []project.Page{{ID: "page", Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver", EN: project.Copy{Title: "Restored page"}}}}
	raw, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

func TestPendingRestoreHiddenAtomicAndScoped(t *testing.T) {
	root := t.TempDir()
	s := restoreInstallation(t, root, true)
	s.call("PUT", "articles/original", `{"id":"original","cms":"manual","title":"Original personal draft","blocks":[]}`, 200)
	id, token := beginRestore(t, s, "Independent copy")
	if strings.Contains(s.call("GET", localAPI, "", 200), id) {
		t.Fatal("pending restore visible")
	}
	s.switchTo(id, 403)
	s.call("GET", "articles/"+restoredArticle, "", 404)
	restoreRequest(t, s, "PUT", "article/"+restoredArticle, "wrong", restoredDraft, 403)
	restoreRequest(t, s, "PUT", "article/"+strings.Repeat("2", 32), token, restoredDraft, 403)
	restoreRequest(t, s, "PUT", "article/"+restoredArticle, token, strings.Replace(restoredDraft, `"site":""`, `"site":"https://example.invalid"`, 1), 400)
	restoreRequest(t, s, "PUT", "article/"+restoredArticle, token, restoredDraft, 200)
	restoreRequest(t, s, "PUT", "article/"+restoredArticle, token, restoredDraft, 200)
	restoreRequest(t, s, "PUT", "article/"+restoredArticle, token, strings.Replace(restoredDraft, "Restored draft", "Other", 1), 409)
	restoreRequest(t, s, "POST", "commit", token, `{"manifest":"`+restoreManifest+`","confirm":true}`, 409)
	restoreRequest(t, s, "PUT", "project/"+restoredVisual, token, restoreVisual(t, "Elcomware — Restricted"), 400)
	restoreRequest(t, s, "PUT", "project/"+restoredVisual, token, restoreVisual(t, "Restored visual"), 200)
	restoreRequest(t, s, "PUT", "brand", token, restoredKit, 200)
	restoreRequest(t, s, "POST", "commit", token, `{"manifest":"`+restoreManifest+`","confirm":true}`, 200)
	if !strings.Contains(s.call("GET", localAPI, "", 200), id) {
		t.Fatal("committed restore missing")
	}
	if !strings.Contains(s.call("GET", "articles/original", "", 200), "Original personal draft") {
		t.Fatal("original changed")
	}
	s.call("GET", "articles/"+restoredArticle, "", 404)
	s.switchTo(id, 200)
	if !strings.Contains(s.call("GET", "articles/"+restoredArticle, "", 200), "Restored draft") {
		t.Fatal("restored data missing")
	}
	s.call("GET", "articles/original", "", 404)
	if !strings.Contains(s.call("GET", "projects/"+restoredVisual, "", 200), "Restored visual") {
		t.Fatal("restored visual missing")
	}
	if !strings.Contains(s.call("GET", "kits", "", 200), "Recovered kit") {
		t.Fatal("brand missing")
	}
}
func TestRestoreCancelAndJournalReapDoNotDeleteExistingClient(t *testing.T) {
	root := t.TempDir()
	s := restoreInstallation(t, root, true)
	existing := s.client("Existing")
	id, token := beginRestore(t, s, "Canceled")
	restoreRequest(t, s, "PUT", "article/"+restoredArticle, token, restoredDraft, 200)
	restoreRequest(t, s, "POST", "abort", token, `{}`, 200)
	if strings.Contains(s.call("GET", localAPI, "", 200), id) {
		t.Fatal("canceled target visible")
	}
	for _, path := range []string{filepath.Join(root, "clients", ".restore-"+id), filepath.Join(root, "clients", id)} {
		if _, err := os.Stat(path); !os.IsNotExist(err) {
			t.Fatal("canceled restore path retained", path, err)
		}
	}
	// An interrupted rename can leave an unpublished target and journal. Reap
	// only that reservation, never an existing client even if journal is stale.
	orphan := strings.Repeat("c", 32)
	db, err := localDB(root)
	if err != nil {
		t.Fatal(err)
	}
	for _, pending := range []string{orphan, existing} {
		if _, err = db.Exec("INSERT INTO pending_local_restore(id) VALUES(?)", pending); err != nil {
			t.Fatal(err)
		}
		if err = os.MkdirAll(filepath.Join(root, "clients", pending), 0700); err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(filepath.Join(root, "clients", pending, restoreMarker), []byte(pending), 0600); err != nil {
			t.Fatal(err)
		}
	}
	db.Close()
	s.call("GET", localAPI, "", 200)
	if _, err = os.Stat(filepath.Join(root, "clients", orphan)); !os.IsNotExist(err) {
		t.Fatal("unpublished orphan retained", err)
	}
	if _, err = os.Stat(filepath.Join(root, "clients", existing)); err != nil {
		t.Fatal("existing client removed", err)
	}
}
func TestRestoreFeatureDisabledAndStaleGeneration(t *testing.T) {
	root := t.TempDir()
	disabled := restoreInstallation(t, root, false)
	restoreRequest(t, disabled, "POST", "begin", "", `{}`, 404)
	s := restoreInstallation(t, t.TempDir(), true)
	_, token := beginRestore(t, s, "Pending")
	stale := *s
	next := s.client("Another")
	s.switchTo(next, 200)
	r := httptest.NewRequest("PUT", "/api/"+localAPI+"/restore/article/"+restoredArticle, strings.NewReader(restoredDraft))
	r.Header.Set(workspaceHeader, stale.generation)
	r.Header.Set("X-Studio-Restore", token)
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	s.h.ServeHTTP(w, r)
	if w.Code != 409 {
		t.Fatal("stale generation wrote staged restore", w.Code)
	}
	restoreRequest(t, s, "PUT", "article/"+restoredArticle, token, restoredDraft, 403)
}

func TestRestoreCommitCollisionAndExpiredStage(t *testing.T) {
	root := t.TempDir()
	s := restoreInstallation(t, root, true)
	id, token := beginRestore(t, s, "Conflict")
	existing := s.client("Conflict")
	restoreRequest(t, s, "PUT", "article/"+restoredArticle, token, restoredDraft, 200)
	restoreRequest(t, s, "PUT", "project/"+restoredVisual, token, restoreVisual(t, "Restored visual"), 200)
	restoreRequest(t, s, "PUT", "brand", token, restoredKit, 200)
	restoreRequest(t, s, "POST", "commit", token, `{"manifest":"`+restoreManifest+`","confirm":true}`, 409)
	if dir := s.call("GET", localAPI, "", 200); strings.Contains(dir, id) || !strings.Contains(dir, existing) {
		t.Fatal("restore replaced existing client")
	}
	if _, err := os.Stat(restoreDir(root, id, false)); !os.IsNotExist(err) {
		t.Fatal("failed commit left hidden directory", err)
	}
	id, token = beginRestore(t, s, "Expired")
	s.h.(*bridge).restore.expiry = time.Now().Add(-time.Second)
	restoreRequest(t, s, "PUT", "article/"+restoredArticle, token, restoredDraft, 403)
	if _, err := os.Stat(restoreDir(root, id, true)); !os.IsNotExist(err) {
		t.Fatal("expired restore retained", err)
	}
}
