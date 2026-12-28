//go:build postgres_integration && linux

package postgres_test

import (
	"bytes"
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/adapters/httpapi"
	"github.com/elcomware/verso/internal/adapters/publishing"
	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/domain/project"
	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/postgres"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"

	_ "github.com/lib/pq"
)

// Start a disposable cluster on loopback with a fresh random password.
// No external DSN, account login or publisher is used.
func TestPrivateRestore(t *testing.T) {
	root, err := os.MkdirTemp("/tmp", "studio-pg-")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(root)
	password := rand.Text()
	if err := os.WriteFile(filepath.Join(root, "private"), []byte(password+"\n"), 0600); err != nil {
		t.Fatal(err)
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	port := strconv.Itoa(listener.Addr().(*net.TCPAddr).Port)
	defer listener.Close()
	run := func(program string, args ...string) {
		t.Helper()
		cmd := exec.Command(program, args...)
		cmd.Dir = root
		cmd.Env = []string{"PATH=" + os.Getenv("PATH"), "HOME=" + root, "PGHOST=127.0.0.1", "PGPORT=" + port, "PGPASSWORD=" + password, "PGUSER=postgres", "LC_ALL=C"}
		if out, err := cmd.CombinedOutput(); err != nil {
			log, _ := os.ReadFile(filepath.Join(root, "pg.log"))
			t.Fatalf("%s: %v %s %s", program, err, out, log)
		}
	}
	run("initdb", "-D", "data", "-U", "postgres", "--no-locale", "-E", "UTF8", "--auth-host=scram-sha-256", "--auth-local=reject", "--pwfile=private")
	listener.Close()
	run("pg_ctl", "-D", "data", "-l", "pg.log", "-o", "-p "+port+" -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c shared_buffers=16MB -c max_connections=12", "-w", "start")
	defer run("pg_ctl", "-D", "data", "-m", "fast", "-w", "stop")
	run("createdb", "original")
	run("createdb", "restored")
	ctx := t.Context()
	open := func(database string) *sql.DB {
		db, err := sql.Open("postgres", "user=postgres sslmode=disable host=127.0.0.1 port="+port+" password="+password+" dbname="+database)
		if err != nil {
			t.Fatal(err)
		}
		db.SetMaxOpenConns(2)
		if err := postgres.Init(ctx, db); err != nil {
			t.Fatal(err)
		}
		return db
	}
	original := open("original")
	defer original.Close()
	store := func(db *sql.DB, workspace string) postgres.Store {
		s, err := postgres.New(db, workspace)
		if err != nil {
			t.Fatal(err)
		}
		return s
	}
	if _, err := postgres.New(original, ""); !errors.Is(err, project.ErrInvalid) {
		t.Fatal("missing workspace accepted")
	}
	team := store(original, "team")
	other := store(original, "personal")
	icon, err := os.ReadFile("../../../../packaging/assets/icon.png")
	if err != nil {
		t.Fatal(err)
	}
	image := "data:image/png;base64," + base64.StdEncoding.EncodeToString(icon)
	const count = 25
	saved := map[string]project.Project{}
	jobIDs := map[string]bool{}
	withHost := func(s postgres.Store, name string, trial func(request)) {
		t.Helper()
		queue, err := sqlite.Open(filepath.Join(root, name+".db"))
		if err != nil {
			t.Fatal(err)
		}
		defer queue.DB.Close()
		mux := http.NewServeMux()
		httpapi.Mount(mux, application.ProjectService{Repo: s, Now: time.Now}, nil)
		stop, err := publishing.MountScoped(mux, queue.DB, func(context.Context) bool { return false }, false)
		if err != nil {
			t.Fatal(err)
		}
		defer stop()
		host := httptest.NewServer(mux)
		defer host.Close()
		trial(client(t, host))
	}
	withHost(team, "original", func(call request) {
		for i := range count {
			id := fmt.Sprintf("campaign-%02d", i)
			draft := project.Project{ID: id, Schema: 2, Name: "Atelier " + id, Locale: "fr", Format: "portrait", Pages: []project.Page{{
				ID: "cover", Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver",
				EN: project.Copy{Title: "Open studio"}, FR: project.Copy{Title: "Portes ouvertes"},
			}}}
			path := "projects/" + id
			call("PUT", path, draft, 200, nil)
			call("PUT", path, draft, 409, nil)
			var result project.Project
			call("GET", path, nil, 200, &result)
			if result.Revision != 1 || !reflect.DeepEqual(result.Pages, draft.Pages) {
				t.Fatal("draft changed")
			}
			if i == 0 {
				if _, err := other.Get(ctx, id); !errors.Is(err, project.ErrMissing) {
					t.Fatal("cross-workspace read")
				}
				if err := other.Remove(ctx, id, 1); !errors.Is(err, project.ErrConflict) {
					t.Fatal("cross-workspace delete")
				}
				personal := application.ProjectService{Repo: other, Now: time.Now}
				draft.Name = "Personal"
				draft.ContentType, draft.Format = "diagram", "square"
				if _, err := personal.Save(ctx, draft); err != nil {
					t.Fatal(err)
				}
				if items, err := other.All(ctx); err != nil || len(items) != 1 || items[0].ContentType != "diagram" || items[0].Format != "square" {
					t.Fatal("personal metadata", items, err)
				}
				result.Name = "Revised"
				call("PUT", path, result, 200, nil)
				call("PUT", path, result, 409, nil)
				call("GET", path, nil, 200, &result)
				if result.Revision != 2 || result.Name != "Revised" {
					t.Fatal("stale revision accepted")
				}
			}
			saved[id] = result
			var job core.Delivery
			call("POST", "deliveries", map[string]any{"id": "reminder-" + id, "channel": "linkedin", "project": id, "auto": false, "caption": result.Name, "image": image, "alt": "Studio", "timeZone": "Africa/Lome", "scheduledAt": time.Now().UTC().Add(48*time.Hour + time.Duration(i)*time.Minute)}, 200, &job)
			if job.Status != "queued" || job.ID == "" || jobIDs[job.ID] {
				t.Fatal("unexpected job")
			}
			jobIDs[job.ID] = true
		}
	})
	// The write boundary covers both databases. Copy SQLite only after
	// closing its final connection and confirming a clean WAL checkpoint.
	run("pg_dump", "--format=custom", "--file=projects.dump", "original")
	if file, err := os.Stat(filepath.Join(root, "original.db-wal")); err == nil && file.Size() != 0 || err != nil && !os.IsNotExist(err) {
		t.Fatal("uncheckpointed queue")
	}
	queueData, err := os.ReadFile(filepath.Join(root, "original.db"))
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(root, "restored.db"), queueData, 0600); err != nil {
		t.Fatal(err)
	}
	if err = team.Remove(ctx, "campaign-00", 1); !errors.Is(err, project.ErrConflict) {
		t.Fatal("stale deletion accepted")
	}
	if err = team.Remove(ctx, "campaign-00", 2); err != nil {
		t.Fatal(err)
	}
	run("pg_restore", "--exit-on-error", "--dbname=restored", "projects.dump")
	dump, err := os.Stat(filepath.Join(root, "projects.dump"))
	if err != nil {
		t.Fatal(err)
	}
	restored := open("restored")
	defer restored.Close()
	var disk int64
	if err := restored.QueryRowContext(ctx, "SELECT pg_total_relation_size('studio_projects')").Scan(&disk); err != nil {
		t.Fatal(err)
	}
	t.Logf("PostgreSQL relation %d bytes, dump %d bytes, queue %d bytes", disk, dump.Size(), len(queueData))
	personal, err := store(restored, "personal").Get(ctx, "campaign-00")
	if err != nil || personal.Name != "Personal" {
		t.Fatal("private workspace lost", err)
	}
	var cancelled string
	recovered := store(restored, "team")
	withHost(recovered, "restored", func(call request) {
		var list []project.Summary
		call("GET", "projects", nil, 200, &list)
		if len(list) != count {
			t.Fatal("restored projects count")
		}
		for _, item := range list {
			if item.ContentType != "poster" || item.Format != "portrait" {
				t.Fatal("team metadata after restore", item)
			}
		}
		for id, want := range saved {
			var got project.Project
			call("GET", "projects/"+id, nil, 200, &got)
			if !reflect.DeepEqual(want, got) {
				t.Fatal("document mismatch", id)
			}
		}
		var jobs []core.Delivery
		call("GET", "deliveries", nil, 200, &jobs)
		for _, job := range jobs {
			if job.Auto || job.Status != "queued" || !jobIDs[job.ID] {
				t.Fatal("unexpected restored job")
			}
			delete(jobIDs, job.ID)
			var media struct{ Image string }
			call("GET", "deliveries/"+job.ID+"/media", nil, 200, &media)
			if media.Image != image {
				t.Fatal("media mismatch")
			}
		}
		if len(jobIDs) != 0 {
			t.Fatal("lost jobs")
		}
		cancelled = jobs[0].ID
		call("DELETE", "deliveries/"+cancelled, nil, 200, nil)
	})
	withHost(recovered, "restored", func(call request) {
		var jobs []core.Delivery
		call("GET", "deliveries", nil, 200, &jobs)
		if len(jobs) != count {
			t.Fatal("jobs lost on restart")
		}
		seen := 0
		for _, job := range jobs {
			if job.Status == "cancelled" {
				seen++
				if job.ID != cancelled {
					t.Fatal("wrong cancellation")
				}
			}
		}
		if seen != 1 {
			t.Fatal("cancellation lost")
		}
	})
	var usage syscall.Rusage
	if err := syscall.Getrusage(syscall.RUSAGE_SELF, &usage); err != nil {
		t.Fatal(err)
	}
	t.Logf("Go server and test client, CPU %.3f s, peak RSS %d KiB, GOMAXPROCS %d",
		float64(usage.Utime.Nano()+usage.Stime.Nano())/1e9, usage.Maxrss, runtime.GOMAXPROCS(0))

}

type request func(string, string, any, int, any)

func client(t *testing.T, host *httptest.Server) request {
	return func(method, path string, payload any, want int, out any) {
		t.Helper()
		var body io.Reader
		if payload != nil {
			raw, err := json.Marshal(payload)
			if err != nil {
				t.Fatal(err)
			}
			body = bytes.NewReader(raw)
		}
		req, err := http.NewRequestWithContext(t.Context(), method, host.URL+"/api/"+path, body)
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Content-Type", "application/json")
		res, err := host.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		if res.StatusCode != want {
			b, _ := io.ReadAll(io.LimitReader(res.Body, 256))
			t.Fatalf("%s %s got %d: %s", method, path, res.StatusCode, strings.TrimSpace(string(b)))
		}
		if out != nil {
			if err := json.NewDecoder(res.Body).Decode(out); err != nil {
				t.Fatal(err)
			}
		}
	}
}
