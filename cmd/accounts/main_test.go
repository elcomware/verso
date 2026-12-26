package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func TestDeliveryModes(t *testing.T) {
	for _, name := range []string{"DEV_OUTBOX", "SMTP_ADDR", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM"} {
		t.Setenv("STUDIO_ACCOUNTS_"+name, "")
	}
	if _, err := mailer(true); err == nil {
		t.Fatal("delivery must be configured")
	}
	dir := filepath.Join(t.TempDir(), "mail")
	t.Setenv("STUDIO_ACCOUNTS_DEV_OUTBOX", dir)
	if _, err := mailer(false); err == nil {
		t.Fatal("local codes enabled in production")
	}
	if runtime.GOOS != "windows" {
		m, err := mailer(true)
		if err != nil {
			t.Fatal(err)
		}
		if err = m.Send(t.Context(), "alice@example.org", "01234567"); err != nil {
			t.Fatal(err)
		}
		files, err := os.ReadDir(dir)
		if err != nil || len(files) != 1 || filepath.Ext(files[0].Name()) != ".json" {
			t.Fatal("one outbox entry expected")
		}
		info, err := files[0].Info()
		if err != nil || info.Mode().Perm()&0077 != 0 {
			t.Fatal("insecure outbox entry")
		}
		data, err := os.ReadFile(filepath.Join(dir, files[0].Name()))
		var message map[string]string
		if err != nil || json.Unmarshal(data, &message) != nil || message["code"] != "01234567" || message["email"] != "alice@example.org" {
			t.Fatal("invalid outbox message")
		}
	}
	t.Setenv("STUDIO_ACCOUNTS_SMTP_ADDR", "mail.example.org:465")
	t.Setenv("STUDIO_ACCOUNTS_SMTP_FROM", "studio@example.org")
	t.Setenv("STUDIO_ACCOUNTS_SMTP_USER", "test")
	t.Setenv("STUDIO_ACCOUNTS_SMTP_PASSWORD", "example")
	if _, err := mailer(true); err == nil {
		t.Fatal("mixed configuration accepted")
	}
	t.Setenv("STUDIO_ACCOUNTS_DEV_OUTBOX", "")
	if _, err := mailer(false); err != nil {
		t.Fatal(err)
	}
}
