package native

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	_ "modernc.org/sqlite"
)

func TestDeviceReportUsesRealVolumeAndWorkspaceFiles(t *testing.T) {
	dir := t.TempDir()
	db, err := sql.Open("sqlite", filepath.Join(dir, "studio.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	for _, statement := range []string{
		"CREATE TABLE projects(document TEXT)", "CREATE TABLE project_history(document TEXT)",
		"INSERT INTO projects VALUES('draft')", "INSERT INTO project_history VALUES('prior')",
	} {
		if _, err := db.Exec(statement); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.MkdirAll(filepath.Join(dir, "library", "cache"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "library", "cache", "preview"), make([]byte, 321), 0600); err != nil {
		t.Fatal(err)
	}
	target := t.TempDir()
	handler := NewLibrary(dir, db, func() (string, error) { return target, nil })
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/device-library", nil))
	if rec.Code != 200 {
		t.Fatalf("actual device report unavailable: %d", rec.Code)
	}
	var report struct {
		Folder                   string
		Projects, Free, Capacity int64
		Files                    workspaceFiles
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &report); err != nil {
		t.Fatal(err)
	}
	if report.Folder != dir || report.Projects != 10 || report.Capacity <= 0 || report.Free < 0 || report.Free > report.Capacity || report.Files.Cache != 321 || !report.Files.Complete {
		t.Fatalf("invalid actual device report: %+v", report)
	}
	// Read actual filesystem availability independently, allowing background
	// file changes between measurements, not a fake quota or logical content sum.
	free, err := spaceAt(dir)
	if err != nil {
		t.Fatal(err)
	}
	delta := report.Free - free
	if delta < 0 {
		delta = -delta
	}
	if delta > 128<<20 {
		t.Fatalf("reported availability diverged by %d", delta)
	}
	chooser := httptest.NewRecorder()
	handler.ServeHTTP(chooser, httptest.NewRequest(http.MethodPut, "/api/device-library", strings.NewReader(`{"op":"choose"}`)))
	var selected struct {
		Name, ID       string
		Free, Capacity int64
	}
	if chooser.Code != 200 || json.Unmarshal(chooser.Body.Bytes(), &selected) != nil || selected.Name != target || selected.ID == "" || selected.Capacity <= 0 || selected.Free > selected.Capacity {
		t.Fatalf("invalid native destination measurement: %d %+v", chooser.Code, selected)
	}
	if proof := os.Getenv("STUDIO_NATIVE_LOCATION_PROOF"); proof != "" {
		if err := os.WriteFile(proof, chooser.Body.Bytes(), 0600); err != nil {
			t.Fatal(err)
		}
	}
	files, err := os.ReadDir(target)
	if err != nil || len(files) > 0 {
		t.Fatal("choosing the target wrote files", err)
	}
}
