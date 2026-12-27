//go:build !studio_no_packs

package accounts

import (
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/social-studio/internal/accountbridge"
	"github.com/elcomware/social-studio/internal/adapters/httpapi"
	"github.com/elcomware/social-studio/internal/adapters/sqlite"
	"github.com/elcomware/social-studio/internal/application"
	"github.com/elcomware/social-studio/internal/packmedia"
	"github.com/elcomware/social-studio/internal/plans"
	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
)

const purchaseRule = "pack.The ritual"

// A disposable catalogue and a two-chunk original. No account data,
// pre-existing third party images or signing keys are required.
func purchasedCatalogue(t *testing.T) (plans.PackRelease, []byte) {
	t.Helper()
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	root := t.TempDir()
	dir := filepath.Join(root, "collection")
	check(os.Mkdir(dir, 0700))
	pub, key, err := ed25519.GenerateKey(rand.Reader)
	check(err)
	t.Setenv("STUDIO_PACK_DIRECTORY", root)
	t.Setenv("STUDIO_PACK_VERIFY_KEY", base64.StdEncoding.EncodeToString(pub))
	store := func(b []byte) string {
		name := fmt.Sprintf("%x", sha256.Sum256(b))
		check(os.WriteFile(filepath.Join(dir, name), b, 0600))
		return name
	}
	picture := image.NewGray(image.Rect(0, 0, 768, 768))
	for i := range picture.Pix {
		picture.Pix[i] = byte(i*31 + (i/768)*19)
	}
	var original, preview bytes.Buffer
	check(jpeg.Encode(&original, picture, nil))
	check(jpeg.Encode(&preview, picture.SubImage(image.Rect(0, 0, 80, 80)), nil))
	info := map[string]any{
		"id": "collection", "version": 2, "name": "Collection", "french": "Collection", "rule": purchaseRule,
		"purchaseOnly": true, "rights": "Local test", "rightsFr": "Test local", "minEditor": 1,
		"allowDelivery": true, "allowEditing": true, "allowExports": true, "allowProjectCopies": true, "previewCleared": true,
		"items": []any{map[string]any{"id": "test", "name": "Test", "french": "Test", "mime": "image/jpeg",
			"bytes": original.Len(), "digest": store(original.Bytes()), "preview": store(preview.Bytes())}},
	}
	b, err := json.Marshal(info)
	check(err)
	check(os.WriteFile(filepath.Join(dir, "manifest.json"), b, 0600))
	check(os.WriteFile(filepath.Join(dir, "manifest.sig"), ed25519.Sign(key, b), 0600))
	return plans.PackRelease{ID: "collection", Version: 2, Revision: fmt.Sprintf("%x", sha256.Sum256(b))}, original.Bytes()
}

type packDevice func(path, body string, status int) []byte

// Each installation owns a separate disk-backed SQLite index. Only the
// account service and a read-only catalogue are shared.
func openPackDevice(t *testing.T, origin, dir, device string) (packDevice, func()) {
	t.Helper()
	h, stop, err := accountbridge.New(accountbridge.Config{
		Origin: origin, Directory: dir, Device: device, Mobile: device == "android",
		Open: func(folder string, _ bool, rules plans.Source, _ projectsync.Remote) (http.Handler, func(), error) {
			if err := os.MkdirAll(folder, 0700); err != nil {
				return nil, nil, err
			}
			repo, err := sqlite.Open(filepath.Join(folder, "studio.db"))
			if err != nil {
				return nil, nil, err
			}
			mux := http.NewServeMux()
			httpapi.Mount(mux, application.Studio{Repo: repo, Now: time.Now}, nil)
			err = packmedia.Mount(mux, repo.DB, folder, rules)
			return mux, func() { repo.DB.Close() }, err
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	gen := ""
	call := func(path, body string, want int) []byte {
		t.Helper()
		method := "GET"
		if body != "" {
			method = "POST"
			if strings.HasPrefix(path, "projects/") {
				method = "PUT"
			}
		}
		req := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Studio-Workspace", gen)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("%s returned %d want %d", path, w.Code, want)
		}
		gen = w.Header().Get("X-Studio-Workspace")
		return w.Body.Bytes()
	}
	call("billing", "", 200)
	return call, stop
}

func (d packDevice) signIn(t *testing.T, google *mockGoogle, email string) {
	google.user = googleUser{Subject: "fixture-" + strings.Split(email, "@")[0], Email: email, Verified: true}
	t.Helper()
	var redirect struct{ URL string }
	if json.Unmarshal(d("account/google/start", `{"mode":"login"}`, 200), &redirect) != nil {
		t.Fatal("missing sign-in URL")
	}
	u, err := url.Parse(redirect.URL)
	if err != nil || u.Query().Get("scope") != "openid email" {
		t.Fatal("unexpected provider scope")
	}
	google.challenge = u.Query().Get("code_challenge")
	google.scope = u.Query().Get("scope")
	code := google.callback(u.Query().Get("state"), 200)
	d("account/google/finish", fmt.Sprintf(`{"code":%q}`, code), 200)
}

func deliveryFixture(t *testing.T) (*testSale, *mockGoogle, plans.PackRelease, []byte) {
	t.Helper()
	release, bytesWant := purchasedCatalogue(t)
	f, _ := sandboxFixture(t)
	listed := f.s.annual.Offers[purchaseRule]
	listed.Release = &release
	f.s.annual.Offers[purchaseRule] = listed
	// Load the edition from the same private registry file the account server uses.
	configureEvents(t, f)
	sale := &testSale{f: f, tier: "ultimate"}
	f.s.annual.transport = sale
	f.owner = "creator@gmail.com"
	google := &mockGoogle{fixture: f, status: 200}
	if err := ConfigureGoogle(f.s, gTestID, gTestSecret, gTestCallback); err != nil {
		t.Fatal(err)
	}
	f.s.google.client.Transport = google
	return sale, google, release, bytesWant
}

func (d packDevice) verifiedCopy(t *testing.T, revision string, want []byte) []byte {
	t.Helper()
	var original []byte
	for len(original) < len(want) {
		var result struct{ Bytes []byte }
		part := fmt.Sprintf(`{"revision":%q,"items":["test"],"project":"post","offset":%d}`, revision, len(original))
		if json.Unmarshal(d("pack-media/use", part, 200), &result) != nil || len(result.Bytes) == 0 {
			t.Fatal("missing original chunk")
		}
		original = append(original, result.Bytes...)
	}
	if !bytes.Equal(original, want) {
		t.Fatal("restored original differs")
	}
	return original
}

func TestPurchasedPackAcrossInstallations(t *testing.T) {
	sale, google, release, bytesWant := deliveryFixture(t)
	f := sale.f
	host := httptest.NewServer(f.s)
	defer host.Close()
	web, closeWeb := openPackDevice(t, host.URL, t.TempDir(), "Web")
	defer closeWeb()
	web.signIn(t, google, f.owner)
	web("billing/activate", `{"offer":"ultimate","key":"plan-key"}`, 200)
	request := fmt.Sprintf(`{"revision":%q,"items":["test"],"project":"post"}`, release.Revision)
	firstDir := t.TempDir()
	first, stop := openPackDevice(t, host.URL, firstDir, "linux")
	first.signIn(t, google, f.owner)
	// The plan includes this style, but not the separate signed media.
	first("pack-media/step", request, 403)
	const purchase = `{"offer":"pack.The ritual","key":"pack-key"}`
	web("billing/activate", purchase, 200)
	web("billing/activate", purchase, 200)
	var count int
	if err := f.s.db.QueryRow("SELECT count(*) FROM annual_grants WHERE slot=?", purchaseRule).Scan(&count); err != nil || count != 1 {
		t.Fatal("duplicate pack claim")
	}
	progress := func(device packDevice, done bool) int {
		t.Helper()
		var result struct {
			Done    bool
			Written int
		}
		if err := json.Unmarshal(device("pack-media/step", request, 200), &result); err != nil || result.Done != done || result.Written <= 0 {
			t.Fatalf("unexpected transfer result %+v", result)
		}
		return result.Written
	}
	n := progress(first, false)
	first("pack-media/use", request, 409)
	stop()
	first, stop = openPackDevice(t, host.URL, firstDir, "linux")
	defer stop()
	sale.mode = "pack outage"
	first("pack-media/step", request, 403)
	sale.mode = "plan expiry"
	if n+progress(first, true) != len(bytesWant) {
		t.Fatal("restart did not resume at stored offset")
	}
	second, closeSecond := openPackDevice(t, host.URL, t.TempDir(), "android")
	second.signIn(t, google, f.owner)
	defer closeSecond()
	second("pack-media/use", request, 409)
	if progress(second, false)+progress(second, true) != len(bytesWant) {
		t.Fatal("second device restore")
	}
	other, closeOther := openPackDevice(t, host.URL, t.TempDir(), "Web")
	other.signIn(t, google, "other@gmail.com")
	defer closeOther()
	other("pack-media/step", request, 403)
	// Even a provider-side email change must not move this receipt to
	// a second Studio account or replace the original owner.
	other("billing/activate", purchase, 422)
	originalOwner := f.owner
	f.owner = "other@gmail.com"
	other("billing/activate", purchase, 409)
	f.owner = originalOwner
	// Reassigning an offer cannot silently migrate a previous purchase.
	newer := release
	newer.Version++
	listed := f.s.annual.Offers[purchaseRule]
	listed.Release = &newer
	f.s.annual.Offers[purchaseRule] = listed
	web("billing/activate", purchase, 409)
	// Reopening both copies still requires the exact original release.
	for _, d := range []packDevice{first, second} {
		var st status
		if json.Unmarshal(d("billing", "", 200), &st) != nil || st.Tier != plans.Free || st.Packs[purchaseRule].IsZero() {
			t.Fatal("pack did not survive plan expiry")
		}
		d.verifiedCopy(t, release.Revision, bytesWant)
	}
}

// Google and Freemius respond in memory. Both workspaces use the real
// account bridge, project routes, signed catalogue and SQLite adapters.
func TestPackRefundKeepsSavedArtwork(t *testing.T) {
	sale, google, release, original := deliveryFixture(t)
	f := sale.f
	host := httptest.NewServer(f.s)
	defer host.Close()
	web, closeWeb := openPackDevice(t, host.URL, t.TempDir(), "Web")
	defer closeWeb()
	web.signIn(t, google, f.owner)
	const redeem = `{"offer":"pack.The ritual","key":"pack-key"}`
	for _, activation := range []string{`{"offer":"ultimate","key":"plan-key"}`, redeem, `{"offer":"pack.Product pulse","key":"second-pack-key"}`} {
		web("billing/activate", activation, 200)
	}
	dir := t.TempDir()
	phone, closePhone := openPackDevice(t, host.URL, dir, "android")
	phone.signIn(t, google, f.owner)
	phone("billing/activate", redeem, 403)
	request := fmt.Sprintf(`{"revision":%q,"items":["test"],"project":"post"}`, release.Revision)
	for range 2 {
		phone("pack-media/step", request, 200)
	}
	saved := project.Project{ID: "post", Schema: 2, Locale: "fr", Name: "Atelier", Format: "portrait", Pages: []project.Page{{
		ID: "cover", Zoom: 100, Size: 90, Duration: 5, Align: "left", Logo: "none", Accent: "gold",
		EN: project.Copy{Title: "An open studio"}, FR: project.Copy{Title: "Un atelier ouvert"},
		Picture: "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(phone.verifiedCopy(t, release.Revision, original)),
	}}}
	save := func() {
		t.Helper()
		b, err := json.Marshal(saved)
		if err != nil {
			t.Fatal(err)
		}
		phone("projects/post", string(b), 200)
	}
	save()
	before := phone("projects/post", "", 200)
	closePhone()
	sale.mode = "refund"
	for range 2 {
		deliverEvent(t, f.s, signedEvent(packEvent, "22", testPackSecret), 204)
	}
	phone, closePhone = openPackDevice(t, host.URL, dir, "android")
	defer closePhone()
	for _, d := range []packDevice{web, phone} {
		d("pack-media/use", request, 403)
		d("pack-media/step", request, 403)
		var st status
		if json.Unmarshal(d("billing", "", 200), &st) != nil || st.Tier != plans.Ultimate || st.ExpiresAt == nil || !st.ExpiresAt.Equal(f.now.AddDate(1, 0, 0)) ||
			len(st.Packs) != 1 || st.Packs["pack.Product pulse"].IsZero() || st.PackIssues[purchaseRule] != "refund" || st.Annual[purchaseRule].Product != 0 {
			t.Fatal("refund affected plan, other pack, or missing recovery notice")
		}
	}
	if after := phone("projects/post", "", 200); !bytes.Equal(after, before) || json.Unmarshal(after, &saved) != nil {
		t.Fatal("refund changed the existing project")
	}
	saved.Pages[0].FR.Title = "Deux journées ouvertes"
	save()
	phone("pack-media/remove", request, 409)
	phone("account/logout", "{}", 200)
	phone("projects/post", "", 404)
	phone("pack-media/use", request, 403)
	phone.signIn(t, google, "other@gmail.com")
	phone("projects/post", "", 404)
	phone("pack-media/step", request, 403)
	phone("account/logout", "{}", 200)
	phone.signIn(t, google, f.owner)
	phone("pack-media/use", request, 403)
	var reopened project.Project
	if json.Unmarshal(phone("projects/post", "", 200), &reopened) != nil || reopened.Revision != 2 || len(reopened.Pages) != 1 ||
		reopened.Pages[0].FR.Title != saved.Pages[0].FR.Title || reopened.Pages[0].Picture != saved.Pages[0].Picture {
		t.Fatal("signed-in creator lost their edited copy")
	}
	sale.mode = "renew"
	phone.verifiedCopy(t, release.Revision, original)
}
