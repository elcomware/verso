package accounthost

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/elcomware/verso/internal/adapters/accounts"
	"github.com/elcomware/verso/internal/infrastructure/database"
)

func TestHostedGoogleIsSeparateFromLocalSandbox(t *testing.T) {
	t.Setenv("STUDIO_ACCOUNTS_GOOGLE_CLIENT_ID", "studio-fixture.apps.googleusercontent.com")
	t.Setenv("STUDIO_ACCOUNTS_GOOGLE_CLIENT_SECRET", "test-fixture")
	t.Setenv("STUDIO_ACCOUNTS_GOOGLE_CALLBACK", "https://accounts.example.org/v1/google/callback")
	settings, err := googleSettings(false, "", accounts.GoogleLocalListen)
	if err != nil {
		t.Fatal(err)
	}
	db, err := database.OpenAccounts(filepath.Join(t.TempDir(), "private"), false)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	h, err := accounts.New(db, nil)
	if err != nil {
		t.Fatal(err)
	}
	if err := settings.configure(h, false, accounts.GoogleLocalListen); err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/v1/google/status", nil))
	var state map[string]bool
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &state) != nil || !state["enabled"] || state["googleOnly"] || state["linked"] || state["drive"] {
		t.Fatal("unexpected Google status for a hosted guest")
	}
}
