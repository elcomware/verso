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
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/social-studio/internal/accountbridge"
	"github.com/elcomware/social-studio/internal/adapters/sqlite"
	"github.com/elcomware/social-studio/internal/packmedia"
	"github.com/elcomware/social-studio/internal/plans"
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
func openPackDevice(t *testing.T, f *fixture, origin, dir, email string) (packDevice, func()) {
	t.Helper()
	h, stop, err := accountbridge.New(accountbridge.Config{
		Origin: origin, Directory: dir, Device: "Web",
		Open: func(folder string, _ bool, rules plans.Source, _ projectsync.Remote) (http.Handler, func(), error) {
			if err := os.MkdirAll(folder, 0700); err != nil {
				return nil, nil, err
			}
			repo, err := sqlite.Open(filepath.Join(folder, "studio.db"))
			if err != nil {
				return nil, nil, err
			}
			mux := http.NewServeMux()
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
	if email != "" {
		f.now = f.now.Add(2 * time.Minute)
		call("account/request", fmt.Sprintf(`{"email":%q}`, email), 200)
		call("account/verify", fmt.Sprintf(`{"email":%q,"code":%q}`, email, f.m[email]), 200)
	}
	return call, stop
}

func TestPurchasedPackAcrossInstallations(t *testing.T) {
	release, bytesWant := purchasedCatalogue(t)
	f, _ := sandboxFixture(t)
	listed := f.s.annual.Offers[purchaseRule]
	listed.Release = &release
	f.s.annual.Offers[purchaseRule] = listed
	// Load the edition from the same private registry file the account server uses.
	configureEvents(t, f)
	sale := &testSale{f: f, tier: "ultimate"}
	f.s.annual.transport = sale
	host := httptest.NewServer(f.s)
	defer host.Close()
	web := f.login(f.owner, "Web")
	f.call("activate", web.Token, `{"offer":"ultimate","key":"plan-key"}`, 200)
	request := fmt.Sprintf(`{"revision":%q,"items":["test"],"project":"post"}`, release.Revision)
	firstDir := t.TempDir()
	first, stop := openPackDevice(t, f, host.URL, firstDir, f.owner)
	// The plan includes this style, but not the separate signed media.
	first("pack-media/step", request, 403)
	const purchase = `{"offer":"pack.The ritual","key":"pack-key"}`
	f.call("activate", web.Token, purchase, 200)
	f.call("activate", web.Token, purchase, 200)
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
	first, stop = openPackDevice(t, f, host.URL, firstDir, "")
	defer stop()
	sale.mode = "pack outage"
	first("pack-media/step", request, 403)
	sale.mode = "plan expiry"
	if n+progress(first, true) != len(bytesWant) {
		t.Fatal("restart did not resume at stored offset")
	}
	second, closeSecond := openPackDevice(t, f, host.URL, t.TempDir(), f.owner)
	defer closeSecond()
	second("pack-media/use", request, 409)
	if progress(second, false)+progress(second, true) != len(bytesWant) {
		t.Fatal("second device restore")
	}
	other, closeOther := openPackDevice(t, f, host.URL, t.TempDir(), "other@example.org")
	defer closeOther()
	other("pack-media/step", request, 403)
	for _, d := range []packDevice{first, second} {
		var result struct{ Bytes []byte }
		if json.Unmarshal(d("pack-media/use", request, 200), &result) != nil || !bytes.Equal(result.Bytes, bytesWant[:n]) {
			t.Fatal("unexpected original")
		}
	}
	// Even a provider-side email change must not move this receipt to
	// a second Studio account or replace the original owner.
	f.now = f.now.Add(2 * time.Minute)
	replay := f.login("other@example.org", "Web")
	f.call("activate", replay.Token, purchase, 422)
	originalOwner := f.owner
	f.owner = replay.Email
	f.call("activate", replay.Token, purchase, 409)
	f.owner = originalOwner
	// Reassigning an offer cannot silently migrate a previous purchase.
	newer := release
	newer.Version++
	listed.Release = &newer
	f.s.annual.Offers[purchaseRule] = listed
	f.call("activate", web.Token, purchase, 409)
	if restored := f.call("me", web.Token, "", 200); restored.PackReleases[purchaseRule] != release || restored.Tier != plans.Free {
		t.Fatal("purchase mapping changed")
	}
	sale.mode = "refund"
	for range 2 {
		deliverEvent(t, f.s, signedEvent(packEvent, "22", testPackSecret), 204)
	}
	first("pack-media/use", request, 403)
	second("pack-media/step", request, 403)
	if restored := f.call("me", web.Token, "", 200); len(restored.PackReleases) != 0 || restored.Tier != plans.Ultimate {
		t.Fatal("refund damaged plan or retained purchase")
	}
}
