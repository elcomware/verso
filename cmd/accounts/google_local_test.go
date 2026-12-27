package main

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/accounts"
)

const exampleWeb = `{"web":{"client_id":"fixture.apps.googleusercontent.com","client_secret":"sample-not-a-real-secret","project_id":"example","redirect_uris":["https://example.org/v1/google/callback","http://127.0.0.1:7892/v1/google/callback"]}}`

func googleFileFixture(t *testing.T) string {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("the local Google JSON option requires POSIX permissions")
	}
	path := filepath.Join(t.TempDir(), "private-google-filename.json")
	if err := os.WriteFile(path, []byte(exampleWeb), 0600); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestPrivateWebFile(t *testing.T) {
	path := googleFileFixture(t)
	settings, err := readGoogleWeb(path)
	if err != nil || settings.id != "fixture.apps.googleusercontent.com" || settings.callback != accounts.GoogleLocalCallback || settings.secret != "sample-not-a-real-secret" {
		t.Fatal("incorrect Google Web import")
	}
	reject := func(file string) {
		t.Helper()
		if _, err := readGoogleWeb(file); err != badGoogleFile || strings.Contains(err.Error(), filepath.Base(path)) || strings.Contains(err.Error(), settings.secret) {
			t.Fatal("invalid Google file accepted or sensitive details returned")
		}
	}
	reject(path + ".missing")
	reject(filepath.Dir(path))
	if err := os.Symlink(path, path+".link"); err != nil {
		t.Fatal(err)
	}
	reject(path + ".link")
	for _, mode := range []os.FileMode{0644, 0640, 0700} {
		if err := os.Chmod(path, mode); err != nil {
			t.Fatal(err)
		}
		reject(path)
	}
	if err := os.Chmod(path, 0600); err != nil {
		t.Fatal(err)
	}
	for _, invalid := range []string{
		"{}", exampleWeb + "{}", exampleWeb + strings.Repeat(" ", 65536),
		strings.Replace(exampleWeb, `"web"`, `"installed"`, 1),
		strings.Replace(exampleWeb, `"web"`, `"web":{},"web"`, 1),
		strings.Replace(exampleWeb, `"client_id"`, `"client_id":"bad","client_id"`, 1),
		strings.Replace(exampleWeb, `"client_secret"`, `"secret"`, 1),
		strings.Replace(exampleWeb, "127.0.0.1", "localhost", 1),
		strings.Replace(exampleWeb, "7892", "7893", 1),
		strings.Replace(exampleWeb, "7892/v1/google/callback", "7892/v1/google/callback?query", 1),
	} {
		if err := os.WriteFile(path, []byte(invalid), 0600); err != nil {
			t.Fatal(err)
		}
		reject(path)
	}
}

func TestGoogleLocalRequiresOptInAndSandbox(t *testing.T) {
	for _, name := range []string{
		"STUDIO_ACCOUNTS_FREEMIUS_TOKEN", "STUDIO_ACCOUNTS_OFFER_DRAFTS", "STUDIO_ACCOUNTS_ANNUAL_SANDBOX", "STUDIO_ACCOUNTS_PLAN_OWNER_ID",
		"STUDIO_ACCOUNTS_PRIVATE_ARCHIVE", "STUDIO_ACCOUNTS_GOOGLE_CLIENT_ID", "STUDIO_ACCOUNTS_GOOGLE_CLIENT_SECRET", "STUDIO_ACCOUNTS_GOOGLE_CALLBACK",
		"STUDIO_FREEMIUS_PRODUCT_ID", "STUDIO_FREEMIUS_CHECKOUT_PLAN_ID", "STUDIO_FREEMIUS_MINI_PLAN_IDS", "STUDIO_FREEMIUS_MAX_PLAN_IDS",
		"STUDIO_FREEMIUS_ULTIMATE_PLAN_IDS", "STUDIO_FREEMIUS_PRO_PLAN_IDS",
	} {
		t.Setenv(name, "")
	}
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "true")
	file := googleFileFixture(t)
	sender := outbox(t.TempDir())
	const address = accounts.GoogleLocalListen
	if _, err := googleSettings(true, file, address, sender); err != nil {
		t.Fatal(err)
	}
	if _, err := googleSettings(false, file, address, sender); err == nil {
		t.Fatal("file enabled Google test mode")
	}
	if _, err := googleSettings(true, file, address, delivery{}); err == nil {
		t.Fatal("SMTP accepted")
	}
	if _, err := googleSettings(true, "", address, sender); err == nil {
		t.Fatal("missing registration accepted")
	}
	for _, bad := range []string{"localhost:7892", "127.0.0.1:7891", "[::1]:7892", "0.0.0.0:7892"} {
		if _, err := googleSettings(true, file, bad, sender); err == nil {
			t.Fatal("wrong local listener accepted")
		}
	}
	for _, key := range []string{
		"STUDIO_ACCOUNTS_GOOGLE_CLIENT_ID", "STUDIO_ACCOUNTS_GOOGLE_CLIENT_SECRET", "STUDIO_ACCOUNTS_GOOGLE_CALLBACK",
		"STUDIO_ACCOUNTS_FREEMIUS_TOKEN", "STUDIO_ACCOUNTS_ANNUAL_SANDBOX", "STUDIO_FREEMIUS_PRODUCT_ID", "STUDIO_FREEMIUS_MAX_PLAN_IDS", "STUDIO_ACCOUNTS_PLAN_OWNER_ID",
	} {
		t.Setenv(key, "value")
		if _, err := googleSettings(true, file, address, sender); err == nil {
			t.Fatalf("mixed setting %s accepted", key)
		}
		t.Setenv(key, "")
	}
	t.Setenv("STUDIO_ACCOUNTS_GOOGLE_CLIENT_ID", "fixture.apps.googleusercontent.com")
	t.Setenv("STUDIO_ACCOUNTS_GOOGLE_CLIENT_SECRET", "fake")
	t.Setenv("STUDIO_ACCOUNTS_GOOGLE_CALLBACK", accounts.GoogleLocalCallback)
	if _, err := googleSettings(true, "", address, sender); err != nil {
		t.Fatal(err)
	}
	for _, mode := range []string{"false", ""} {
		t.Setenv("STUDIO_FREEMIUS_SANDBOX", mode)
		if _, err := googleSettings(true, "", address, sender); err == nil {
			t.Fatal("missing explicit sandbox")
		}
	}
}
