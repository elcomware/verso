package database

import (
	"flag"
	"os"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/ports/hosting"
)

func cleanSettings(t *testing.T) {
	t.Helper()
	for _, entry := range os.Environ() {
		key, _, _ := strings.Cut(entry, "=")
		if strings.HasPrefix(key, "PG") || strings.HasPrefix(key, "STUDIO_PROJECT_") ||
			key == "STUDIO_ACCOUNT_URL" || key == "STUDIO_PUBLISHER_ACCOUNT_ID" || key == "STUDIO_PACK_DIRECTORY" {
			t.Setenv(key, "")
			if err := os.Unsetenv(key); err != nil {
				t.Fatal(err)
			}
		}
	}
}

func TestStoreSelection(t *testing.T) {
	cleanSettings(t)
	if (Server{}).DefaultStore() != SQLite {
		t.Fatal("the regular installation must use SQLite")
	}
	for _, value := range []string{"", "unknown", "sqlite ", "POSTGRES", "postgres"} {
		t.Setenv("STUDIO_PROJECT_STORE", value)
		if (Server{}).DefaultStore() != value {
			t.Fatal("lost the environment selection before command-line parsing")
		}
		if db, err := (Server{}).OpenServer((Server{}).DefaultStore(), hosting.StorageOptions{}); db != nil || err != hosting.ErrStageConfig {
			t.Fatalf("configuration %q unexpectedly accepted", value)
		}
		flags := flag.NewFlagSet("server", flag.ContinueOnError)
		store := flags.String("project-store", (Server{}).DefaultStore(), "")
		if err := flags.Parse([]string{"-project-store=sqlite"}); err != nil {
			t.Fatal(err)
		}
		if db, err := (Server{}).OpenServer(*store, hosting.StorageOptions{}); db != nil || err != nil {
			t.Fatalf("explicit SQLite selection failed: %v", err)
		}
	}
}

func TestStageIsolation(t *testing.T) {
	cleanSettings(t)
	t.Setenv("STUDIO_PROJECT_STORE", Postgres)
	t.Setenv("STUDIO_PROJECT_PG_SOCKET", "/tmp/pg")
	t.Setenv("STUDIO_PROJECT_PG_DATABASE", "local_stage")
	ok := hosting.StorageOptions{Directory: t.TempDir(), AllowPreview: true}
	if dsn, err := stageDSN((Server{}).DefaultStore(), ok); err != nil || dsn != "host=/tmp/pg port=5432 dbname=local_stage sslmode=disable connect_timeout=4" {
		t.Fatalf("local staging selection failed: %v", err)
	}
	reject := func(t *testing.T, name string, cfg hosting.StorageOptions) {
		t.Helper()
		if dsn, err := stageDSN(name, cfg); err != hosting.ErrStageConfig || dsn != "" {
			t.Fatal("unexpectedly accepted a mixed or incomplete configuration")
		}
	}
	reject(t, SQLite, ok)
	reject(t, Postgres, hosting.StorageOptions{Directory: ok.Directory})
	reject(t, Postgres, hosting.StorageOptions{AllowPreview: true})
	reject(t, Postgres, hosting.StorageOptions{Directory: ok.Directory, AllowPreview: true, BillingConfigured: true})
	reject(t, Postgres, hosting.StorageOptions{Directory: ok.Directory, AllowPreview: true, AccountURL: "configured"})
	for key, value := range map[string]string{
		"PGHOST": "", "STUDIO_PROJECT_PG_PORT": "5432", "STUDIO_PROJECT_PG_DATABASE": "not valid",
		"STUDIO_PROJECT_PG_SOCKET": "/tmp/../pg", "STUDIO_ACCOUNT_URL": "configured",
		"STUDIO_PUBLISHER_ACCOUNT_ID": "configured", "STUDIO_PACK_DIRECTORY": "/tmp/content",
	} {
		t.Run(key, func(t *testing.T) {
			t.Setenv(key, value)
			reject(t, Postgres, ok)
		})
	}
}
