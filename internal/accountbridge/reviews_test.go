package accountbridge

import (
	"bytes"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/elcomware/social-studio/internal/accounts"
	"github.com/elcomware/social-studio/internal/adapters/native"
	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
	"github.com/elcomware/social-studio/internal/testgoogle"

	_ "modernc.org/sqlite"
)

func TestMain(m *testing.M) { testgoogle.Install(); os.Exit(m.Run()) }

func TestReviewNativeBridge(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if _, err = db.Exec("PRAGMA foreign_keys=ON"); err != nil {
		t.Fatal(err)
	}

	service, err := accounts.New(db, nil)
	if err == nil {
		err = accounts.ConfigureGoogle(service, testgoogle.ClientID, testgoogle.Secret, testgoogle.Callback)
	}
	if err != nil {
		t.Fatal(err)
	}
	if err = accounts.ConfigureAccess(service, 3, true); err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(service)
	defer server.Close()
	host := remote{origin: server.URL, client: server.Client()}
	signIn := func(email string) *bridge {
		t.Helper()
		challenge, code := host.call(t.Context(), "google/start", "", map[string]string{"mode": "login", "device": "review-test"})
		if code != 200 {
			t.Fatal(code)
		}
		proof := testgoogle.Complete(t, service, challenge.GoogleURL, email)
		user, code := host.call(t.Context(), "google/finish", "", map[string]string{"requestId": challenge.GoogleRequestID, "code": proof})
		if code != 200 {
			t.Fatal(code)
		}
		active := &workspace{generation: "current", transfers: new(atomic.Bool), session: session{AccountID: user.AccountID, Email: email, Expiry: user.SessionExpiry, Token: user.Token}}
		active.transfers.Store(user.ProjectSync)
		return &bridge{remote: host, active: active}
	}
	owner, client := signIn("creator@example.test"), signIn("reader@example.test")
	dispatch := func(b *bridge, method, path, body, generation string, want int) string {
		t.Helper()
		r, err := native.Dispatch(t.Context(), b, method, reviewsPrefix+path, body, map[string]string{"Content-Type": "application/json", workspaceHeader: generation})
		if err != nil || r.Status != want || r.Headers["Cache-Control"] != "no-store" || strings.Contains(r.Body, b.active.Token) {
			t.Fatalf("native %s %s got %d want %d (%v)", method, path, r.Status, want, err)
		}
		return r.Body
	}
	sender := projectClient{owner.remote, owner.active.session, owner.active.transfers}
	doc := project.Project{Schema: 2, ID: "ad", Locale: "en", Name: "Product", Format: "square", Pages: []project.Page{{ID: "cover", Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver", EN: project.Copy{Body: "Private project copy"}}}}
	if _, err := sender.Commit(t.Context(), doc.ID, 0, &doc); err != nil {
		t.Fatal(err)
	}
	var pixels bytes.Buffer
	if err := jpeg.Encode(&pixels, image.NewGray(image.Rect(0, 0, 88, 88)), nil); err != nil {
		t.Fatal(err)
	}
	preview := "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(pixels.Bytes())
	body := `{"project":"ad","revision":1,"recipient":"reader@example.test","hours":1,"pages":[{"id":"cover","preview":"` + preview + `"}]}`
	dispatch(owner, "POST", "", body, "stale", 409)
	owner.active.transfers.Store(false)
	dispatch(owner, "POST", "", body, "current", 403)
	owner.active.transfers.Store(true)
	dispatch(owner, "POST", "", strings.Repeat(" ", projectsync.ReviewLimit+1), "current", 413)
	raw := dispatch(owner, "POST", "", body, "current", 200)
	var invitation projectsync.ReviewInvitation
	if err := json.Unmarshal([]byte(raw), &invitation); err != nil || invitation.Recipient != client.active.Email {
		t.Fatal("review identity mismatch")
	}
	prefix := "/" + invitation.ID
	if got := dispatch(client, "GET", "", "", "current", 200); strings.TrimSpace(got) != "["+strings.TrimSpace(raw)+"]" || strings.Contains(got, "Private project copy") {
		t.Fatal("unexpected list")
	}
	dispatch(client, "GET", prefix+"/cover/preview", "", "current", 200)
	dispatch(client, "GET", prefix+"/cover/original", "", "current", 404)
	dispatch(client, "GET", prefix+"/cover/preview?owner=x", "", "current", 400)
	dispatch(client, "DELETE", prefix, "", "current", 404)
	dispatch(owner, "DELETE", prefix, "", "current", 200)
	dispatch(client, "GET", prefix+"/cover/preview", "", "current", 404)
	dispatch(owner, "POST", "", body, "current", 200)
	if _, err := sender.Commit(t.Context(), doc.ID, 1, &doc); err != nil {
		t.Fatal(err)
	}
	if got := dispatch(client, "GET", "", "", "current", 200); strings.TrimSpace(got) != "[]" {
		t.Fatal("revision did not invalidate")
	}
	if _, err := db.Exec("DELETE FROM sessions WHERE account=?", client.active.AccountID); err != nil {
		t.Fatal(err)
	}
	dispatch(client, "GET", "", "", "current", 401)
	if client.active.transfers.Load() {
		t.Fatal("session revocation left transfer capability enabled")
	}
}

func TestReviewRejectsWrongProfile(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Studio-Account", strings.Repeat("d", 32))
		_, _ = w.Write([]byte("[]"))
	}))
	defer server.Close()
	active := &workspace{generation: "test", transfers: new(atomic.Bool), session: session{AccountID: strings.Repeat("a", 32), Email: "first@example.test", Token: "fixture", Expiry: time.Now().Add(time.Hour)}}
	active.transfers.Store(true)
	b := &bridge{remote: remote{origin: server.URL, client: server.Client()}, active: active}
	r, err := native.Dispatch(t.Context(), b, "GET", reviewsPrefix, "", map[string]string{workspaceHeader: "test"})
	if err != nil || r.Status != 503 {
		t.Fatalf("mismatched account got %d (%v)", r.Status, err)
	}
}

func TestOrganisationReviewBridgeRequiresScopeEcho(t *testing.T) {
	account, org := strings.Repeat("a", 32), strings.Repeat("b", 32)
	for _, echo := range []string{"", strings.Repeat("c", 32), org} {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/organisations/"+org+"/v1/reviews" {
				t.Error("unexpected review scope")
				w.WriteHeader(403)
				return
			}
			w.Header().Set("X-Studio-Account", account)
			if echo != "" {
				w.Header().Set("X-Studio-Organisation", echo)
			}
			_, _ = w.Write([]byte("[]"))
		}))
		active := &workspace{organisation: &projectsync.Organisation{ID: org, Role: "reviewer"}, role: "reviewer", generation: "test", transfers: new(atomic.Bool), session: session{AccountID: account, Email: "member@example.test", Token: "fixture", Expiry: time.Now().Add(time.Hour)}}
		active.transfers.Store(true)
		b := &bridge{remote: remote{origin: server.URL, client: server.Client()}, active: active}
		r, err := native.Dispatch(t.Context(), b, "GET", reviewsPrefix, "", map[string]string{workspaceHeader: "test"})
		server.Close()
		want := 503
		if echo == org {
			want = 200
		}
		if err != nil || r.Status != want {
			t.Fatalf("scope check: got %d, want %d (%v)", r.Status, want, err)
		}
	}
}
