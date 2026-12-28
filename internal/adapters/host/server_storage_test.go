//go:build server && !commercial && !studio_no_planner

package host

import (
	"bytes"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

// This is a SQL stand-in, not a PostgreSQL server or a replacement driver.
// The real postgres.Store, project API, workspace bridge and SQLite queues
// run unchanged. The driver and dump/restore test remains separately opt-in.
func stagePool(t *testing.T) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return db
}

func TestDefaultServerStorageIsSQLite(t *testing.T) {
	for _, name := range []string{"STUDIO_PROJECT_PG_SOCKET", "STUDIO_PROJECT_PG_DATABASE", "STUDIO_ACCOUNT_URL", "STUDIO_PUBLISHER_ACCOUNT_ID"} {
		t.Setenv(name, "")
		if err := os.Unsetenv(name); err != nil {
			t.Fatal(err)
		}
	}
	dir := t.TempDir()
	h, stop, err := fixtureHost().serverStorage(dir, "sqlite")
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	serveWeb(t, localHandler(h, 7891), browserRequest("PUT", webProject, intro), 200)
	if _, err = os.Stat(filepath.Join(dir, "studio.db")); err != nil {
		t.Fatal(err)
	}
	if _, err = os.Stat(filepath.Join(dir, "postgres-stage")); !os.IsNotExist(err) {
		t.Fatal("created a staging profile by default")
	}
}

func TestServerStorageFailClosed(t *testing.T) {
	dir := t.TempDir()
	// Explicit empty settings must never count as permission to open SQLite.
	t.Setenv("STUDIO_PROJECT_PG_DATABASE", "")
	t.Setenv("STUDIO_PROJECT_PG_SOCKET", "")
	reject := func(store string) {
		t.Helper()
		if h, stop, err := fixtureHost().serverStorage(dir, store); err == nil || h != nil || stop != nil {
			t.Fatalf("opened %q", store)
		}
	}
	reject("sqlite")
	reject("postgres")
	reject("unknown")
	t.Setenv("STUDIO_PROJECT_PG_DATABASE", "test_db")
	for _, value := range []string{"localhost", "../pg", "/tmp/a host=other", "/tmp/../test", "/tmp/bad'"} {
		t.Setenv("STUDIO_PROJECT_PG_SOCKET", value)
		reject("postgres")
	}
	t.Setenv("STUDIO_PROJECT_PG_SOCKET", dir)
	reject("postgres") // No socket is listening here, with or without lib/pq.
	if entries, err := os.ReadDir(dir); err != nil || len(entries) != 0 {
		t.Fatalf("unexpected fallback files: %v %v", entries, err)
	}
}

func TestProjectStageIsolation(t *testing.T) {
	db := stagePool(t)
	first, other := t.TempDir(), t.TempDir()
	const header = "X-Studio-Workspace"
	open := func(dir string) (http.Handler, func()) {
		t.Helper()
		h, stop, err := fixtureHost().projectStage(dir, db)
		if err != nil {
			t.Fatal(err)
		}
		closer := sync.OnceFunc(stop)
		t.Cleanup(closer)
		return localHandler(h, 7891), closer
	}
	var generation string
	h, stop := open(first)

	request := func(method, path, body string, status int) string {
		t.Helper()
		r := browserRequest(method, "/api/"+path, body)
		r.Header.Set(header, generation)
		result := serveWeb(t, h, r, status)
		if status == 200 {
			generation = result.Header().Get(header)
		}
		return result.Body.String()
	}
	bootstrap := func() {
		generation = ""
		request("GET", "billing", "", 200)
		if generation == "" {
			t.Fatal("missing workspace generation")
		}
	}
	bootstrap()
	request("PUT", "projects/intro", intro, 200)
	request("PUT", "projects/intro", intro, 409)
	request("GET", "project-sync/intro", "", 404)
	request("GET", "account/google", "", 404)
	request("GET", "media/generation", "", 404)
	request("GET", "drive/files", "", 404)
	badOrigin := browserRequest("GET", webProjects, "")
	badOrigin.Header.Set("Origin", "https://example.invalid")
	serveWeb(t, h, badOrigin, 403)
	var raw bytes.Buffer
	if err := png.Encode(&raw, image.NewRGBA(image.Rect(0, 0, 8, 8))); err != nil {
		t.Fatal(err)
	}
	photo := "data:image/png;base64," + base64.StdEncoding.EncodeToString(raw.Bytes())
	body, err := json.Marshal(map[string]any{"id": "manual-reminder", "channel": "linkedin", "project": "intro", "auto": false, "caption": "Sample", "alt": "Test", "image": photo, "timeZone": "UTC", "scheduledAt": time.Now().UTC().Add(48 * time.Hour)})
	if err != nil {
		t.Fatal(err)
	}
	request("POST", "deliveries", string(body), 200)
	created := request("POST", "account/local-spaces/create", `{"name":"Second client","locale":"en","zone":"UTC"}`, 200)
	var client struct{ Created string }
	if err = json.Unmarshal([]byte(created), &client); err != nil || client.Created == "" {
		t.Fatal("no local client", err)
	}
	old := generation
	request("POST", "account/local-spaces/switch", `{"id":"`+client.Created+`"}`, 200)
	r := browserRequest("GET", webProject, "")
	r.Header.Set(header, old)
	serveWeb(t, h, r, 409)
	checkEmpty := func() {
		t.Helper()
		request("GET", "projects/intro", "", 404)
		request("GET", "deliveries/manual-reminder/media", "", 404)
		if s := request("GET", "deliveries", "", 200); strings.Contains(s, "manual-reminder") {
			t.Fatal("job crossed workspace")
		}
	}
	checkEmpty()
	request("PUT", "projects/intro", strings.Replace(intro, "Présentation", "Client", 1), 200)
	request("POST", "account/local-spaces/switch", `{"id":"personal"}`, 200)
	stop()
	h, stop = open(other)
	bootstrap()
	checkEmpty()
	request("PUT", "projects/intro", strings.Replace(intro, "Présentation", "Other", 1), 200)
	stop()
	h, stop = open(first)
	bootstrap()
	if !strings.Contains(request("GET", "projects/intro", "", 200), "Présentation") {
		t.Fatal("wrong project after reopen")
	}
	if !strings.Contains(request("GET", "deliveries", "", 200), "manual-reminder") {
		t.Fatal("missing job after reopen")
	}
	if !strings.Contains(request("GET", "deliveries/manual-reminder/media", "", 200), photo) {
		t.Fatal("media changed")
	}
	var count int
	if err = db.QueryRow("SELECT count(DISTINCT workspace) FROM studio_projects WHERE id='intro'").Scan(&count); err != nil || count != 3 {
		t.Fatalf("project namespaces: %d, %v", count, err)
	}
	if _, err := os.Stat(filepath.Join(first, "studio.db")); !os.IsNotExist(err) {
		t.Fatal("touched normal profile")
	}
	// A database outage cannot silently redirect writes to local projects.
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	request("GET", "projects/intro", "", 500)
	request("PUT", "projects/intro", intro, 500)
	request("GET", "deliveries/manual-reminder/media", "", 200)
	stop()

	if _, closeOther, err := fixtureHost().projectStage(first, stagePool(t)); err == nil {
		closeOther()
		t.Fatal("existing queue rebound to a different project database")
	}
}
