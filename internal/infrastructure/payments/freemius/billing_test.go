package freemius

import (
	"bytes"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"

	_ "modernc.org/sqlite"
)

const (
	testKey      = "test+key%/=?&"
	activateBody = `{"key":"` + testKey + `"}`
	valid        = `{"plugin_id":"23","plan_id":52,"environment":1,"is_cancelled":false,"expiration":null}`
)

type provider struct {
	t                             *testing.T
	uid                           string
	activate, license, release    string
	activations, checks, releases int
	offline, redirect             bool
}

func (p *provider) RoundTrip(r *http.Request) (*http.Response, error) {
	if r.URL.Scheme != "https" || r.URL.Host != "api.freemius.com" || r.Header.Get("Authorization") != "" {
		p.t.Fatal("unexpected provider")
	}
	var payload credentials
	if r.Method == "POST" {
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			p.t.Fatal(err)
		}
		if payload.Key != testKey || len(payload.UID) != 32 || (p.uid != "" && p.uid != payload.UID) {
			p.t.Fatal("unexpected activation binding")
		}
		p.uid = payload.UID
	}
	var body string
	switch r.Method + " " + r.URL.Path {
	case "POST /v1/products/23/licenses/activate.json":
		p.activations++
		if payload.Title == "" || payload.Install != 0 {
			p.t.Fatal("unexpected activation fields")
		}
		body = p.activate
	case "GET /v1/products/23/installs/42/license.json":
		p.checks++
		q := r.URL.Query()
		if q.Get("license_key") != testKey || q.Get("uid") != p.uid {
			p.t.Fatal("incorrectly encoded validation")
		}
		body = p.license
	case "POST /v1/products/23/licenses/deactivate.json":
		p.releases++
		if payload.Install != 42 {
			p.t.Fatal("wrong install")
		}
		body = p.release
	default:
		p.t.Fatal("unexpected endpoint")
	}
	if p.offline {
		return nil, errors.New("sensitive " + testKey)
	}
	result := &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body)), Header: http.Header{}}
	if p.redirect {
		result.StatusCode = 307
		result.Header.Set("Location", "https://example.invalid/")
	}
	return result, nil
}

func setup(t *testing.T) (*sql.DB, *provider) {
	t.Helper()
	t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", "23")
	t.Setenv("STUDIO_FREEMIUS_PRO_PLAN_IDS", "51, 52")
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "")
	t.Setenv("STUDIO_FREEMIUS_STORAGE_KEY", "")
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	return db, &provider{t: t, activate: `{"plugin_id":23,"install_id":"42","license_plan_id":"52","install_api_token":"sensitive"}`,
		license: valid, release: `{"plugin_id":"23","id":42}`}
}

func newHandler(t *testing.T, db *sql.DB, p *provider) (*http.ServeMux, *service) {
	t.Helper()
	mux := http.NewServeMux()
	s, err := register(mux, db, p)
	if err != nil {
		t.Fatal(err)
	}
	return mux, s
}

func call(t *testing.T, h http.Handler, path, body string, code int) status {
	t.Helper()
	method := "GET"
	if path != "" {
		method = "POST"
	}
	r := httptest.NewRequest(method, "/api/billing"+path, strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json; charset=utf-8")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Header().Get("Cache-Control") != "no-store" || strings.Contains(w.Body.String(), testKey) || strings.Contains(w.Body.String(), "sensitive") || strings.Contains(w.Body.String(), "license_key") {
		t.Fatal("sensitive response")
	}
	var v status
	if w.Code != code || json.Unmarshal(w.Body.Bytes(), &v) != nil {
		t.Fatalf("status %d want %d; response %s", w.Code, code, w.Body.String())
	}
	return v
}

func TestUnconfiguredAndInvalid(t *testing.T) {
	db, p := setup(t)
	t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", "")
	t.Setenv("STUDIO_FREEMIUS_PRO_PLAN_IDS", "")
	h, _ := newHandler(t, db, p)
	if v := call(t, h, "", "", 200); v.Configured || v.Tier != "free" || !v.Sandbox {
		t.Fatal(v)
	}
	call(t, h, "/activate", activateBody, 503)
	for _, body := range []string{"null", "{}", activateBody + "{}", `{"key":"x","tier":"pro"}`, strings.Repeat("x", 4097)} {
		call(t, h, "/activate", body, 400)
	}
	call(t, h, "/deactivate", activateBody, 400)
	if p.activations != 0 {
		t.Fatal("called provider")
	}
	t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", "23")
	for key, value := range map[string]string{"PRO_PLAN_IDS": "-1", "SANDBOX": "no", "STORAGE_KEY": "invalid"} {
		t.Run(key, func(t *testing.T) {
			t.Setenv("STUDIO_FREEMIUS_PRO_PLAN_IDS", "52")
			t.Setenv("STUDIO_FREEMIUS_"+key, value)
			if err := Mount(http.NewServeMux(), db); err == nil {
				t.Fatal("invalid configuration accepted")
			}
		})
	}
}

func TestLifecycle(t *testing.T) {
	for _, mode := range []string{"memory", "sealed", "rotated"} {
		t.Run(mode, func(t *testing.T) {
			db, p := setup(t)
			if mode != "memory" {
				t.Setenv("STUDIO_FREEMIUS_STORAGE_KEY", base64.StdEncoding.EncodeToString(bytes.Repeat([]byte{1}, 32)))
			}
			h, _ := newHandler(t, db, p)
			if v := call(t, h, "/activate", activateBody, 200); v.Tier != "pro" || !v.Activated || v.NeedsKey {
				t.Fatal(v)
			}
			var saved, digest []byte
			if err := db.QueryRow("SELECT sealed, fingerprint FROM billing_installs").Scan(&saved, &digest); err != nil {
				t.Fatal(err)
			}
			if (len(saved) == 0) != (mode == "memory") || bytes.Contains(saved, []byte(testKey)) || bytes.Contains(digest, []byte(testKey)) {
				t.Fatal("bad credential storage")
			}
			call(t, h, "", "", 200)
			if p.checks != 1 {
				t.Fatal("validation was not cached")
			}
			if mode == "rotated" {
				t.Setenv("STUDIO_FREEMIUS_STORAGE_KEY", base64.StdEncoding.EncodeToString(bytes.Repeat([]byte{2}, 32)))
			}
			h, _ = newHandler(t, db, p)
			v := call(t, h, "", "", 200)
			if mode == "sealed" {
				if v.Tier != "pro" || v.NeedsKey {
					t.Fatal(v)
				}
			} else {
				if !v.NeedsKey || v.Tier != "free" {
					t.Fatal(v)
				}
				call(t, h, "/deactivate", "{}", 409)
				call(t, h, "/activate", `{"key":"other"}`, 409)
				if v = call(t, h, "/activate", activateBody, 200); v.Tier != "pro" {
					t.Fatal(v)
				}
			}
			if p.activations != 1 || p.checks != 2 {
				t.Fatal("expected restart validation only")
			}
			p.release = `{"plugin_id":23,"id":24}`
			if !call(t, h, "/deactivate", "{}", 503).Activated {
				t.Fatal("cleared without confirmation")
			}
			p.release = `{"plugin_id":23,"id":"42"}`
			if v = call(t, h, "/deactivate", "{}", 200); v.Activated || v.Tier != "free" {
				t.Fatal(v)
			}
			h, _ = newHandler(t, db, p)
			if v = call(t, h, "", "", 200); v.Activated || v.NeedsKey || v.Tier != "free" {
				t.Fatal(v)
			}
		})
	}
}

func TestRejectIneligibleAndRelease(t *testing.T) {
	for _, invalid := range []string{
		strings.Replace(valid, "23", "24", 1), strings.Replace(valid, "52", "50", 1),
		strings.Replace(valid, ":1", ":0", 1), strings.Replace(valid, "false", "true", 1),
		strings.Replace(valid, `,"expiration":null`, "", 1), strings.Replace(valid, "null", `"2001-01-01 00:00:00"`, 1),
		strings.Replace(valid, `"environment":1,`, "", 1), strings.Replace(valid, `"is_cancelled":false,`, "", 1),
	} {
		db, p := setup(t)
		p.license = invalid
		h, _ := newHandler(t, db, p)
		if v := call(t, h, "/activate", activateBody, 422); v.Tier != "free" || v.Activated || p.releases != 1 {
			t.Fatalf("accepted or retained invalid license %s", invalid)
		}
	}
	db, p := setup(t)
	p.activate = strings.Replace(p.activate, "52", "10", 1)
	h, _ := newHandler(t, db, p)
	call(t, h, "/activate", activateBody, 422)
	if p.checks != 0 || p.releases != 1 {
		t.Fatal("ignored activation plan")
	}
}

func TestProductionExpirationAndRetry(t *testing.T) {
	db, p := setup(t)
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "false")
	p.license = strings.Replace(valid, ":1", ":0", 1)
	p.license = strings.Replace(p.license, "null", `"2028-05-05 00:01:00"`, 1)
	h, s := newHandler(t, db, p)
	now := time.Date(2028, 5, 5, 0, 0, 0, 0, time.UTC)
	s.now = func() time.Time { return now }
	if v := call(t, h, "/activate", activateBody, 200); v.Tier != "pro" || v.Sandbox || v.ExpiresAt == nil {
		t.Fatal(v)
	}
	now = now.Add(time.Minute)
	if v := call(t, h, "", "", 200); v.Tier != "free" || v.Error == "" {
		t.Fatal(v)
	}
	p.offline = true
	now = now.Add(time.Minute)
	if v := call(t, h, "", "", 200); v.Tier != "free" || v.Error == "" {
		t.Fatal(v)
	}
	p.offline = false
	p.license = strings.Replace(p.license, "2028", "2029", 1)
	now = now.Add(time.Minute)
	if v := call(t, h, "", "", 200); v.Tier != "pro" || p.activations != 1 {
		t.Fatal(v)
	}
}

func TestRejectRedirect(t *testing.T) {
	db, p := setup(t)
	p.redirect = true
	h, _ := newHandler(t, db, p)
	if v := call(t, h, "/activate", activateBody, 503); v.Tier != "free" || v.Activated {
		t.Fatal(v)
	}
}

func TestConcurrentActivationAndScope(t *testing.T) {
	db, p := setup(t)
	h, s := newHandler(t, db, p)
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			v := call(t, h, "/activate", activateBody, 200)
			if v.Tier != "pro" {
				t.Error("missing Pro on repeated activation")
			}
		})
	}
	wg.Wait()
	if p.activations != 1 {
		t.Fatal("duplicate activation")
	}
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "false")
	h, other := newHandler(t, db, p)
	if s.c.UID == other.c.UID || call(t, h, "", "", 200).Activated {
		t.Fatal("sandbox leaked into production")
	}
}

func TestGoGateWithoutLicense(t *testing.T) {
	db, _ := setup(t)
	verify, err := MountWithAccess(http.NewServeMux(), db)
	if err != nil || verify(t.Context()) {
		t.Fatal("missing license should not grant Pro")
	}
}

func TestVerifiedPlanChangesOnOneInstallation(t *testing.T) {
	db, p := setup(t)
	t.Setenv("STUDIO_FREEMIUS_PRO_PLAN_IDS", "")
	t.Setenv("STUDIO_FREEMIUS_MINI_PLAN_IDS", "51,52")
	t.Setenv("STUDIO_FREEMIUS_MAX_PLAN_IDS", "53")
	t.Setenv("STUDIO_FREEMIUS_ULTIMATE_PLAN_IDS", "54")
	h, s := newHandler(t, db, p)
	now := time.Now()
	s.now = func() time.Time { return now }
	if v := call(t, h, "/activate", activateBody, 200); v.Tier != plans.Mini || !v.Activated {
		t.Fatal("expected verified Mini activation")
	}
	for _, tc := range []struct {
		id   string
		want plans.Tier
	}{
		{"53", plans.Max}, {"54", plans.Ultimate}, {"51", plans.Mini}, {"60", plans.Free},
	} {
		now = now.Add(6 * time.Minute)
		p.license = strings.Replace(valid, "52", tc.id, 1)
		if got := call(t, h, "", "", 200).Tier; got != tc.want || p.activations != 1 {
			t.Fatalf("verified plan %s yielded %s, want %s, activations %d", tc.id, got, tc.want, p.activations)
		}
	}
}

func TestCheckoutOnlyForSelectedTier(t *testing.T) {
	db, p := setup(t)
	t.Setenv("STUDIO_FREEMIUS_MAX_PLAN_IDS", "53")
	t.Setenv("STUDIO_FREEMIUS_ULTIMATE_PLAN_IDS", "54")
	t.Setenv("STUDIO_FREEMIUS_CHECKOUT_PLAN_ID", "53")
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "false")
	if !allowCheckout {
		if _, _, err := settings(); err == nil {
			t.Fatal("test build advertised checkout")
		}
		return
	}
	h, _ := newHandler(t, db, p)
	v := call(t, h, "", "", 200)
	if v.Tier != plans.Free || v.CheckoutTier != plans.Max || v.Checkout != "https://checkout.freemius.com/product/23/plan/53/" {
		t.Fatal("checkout must be for the configured offer without changing plan")
	}
}

func TestTierCheckoutRequiresProductionBuild(t *testing.T) {
	db, p := setup(t)
	path := filepath.Join(t.TempDir(), "gateway.json")
	if err := os.WriteFile(path, []byte(`{"max":{"provider":"freemius","product":23,"plan":53,"enabled":true}}`), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("STUDIO_SUBSCRIPTION_GATEWAYS", path)
	t.Setenv("STUDIO_FREEMIUS_MAX_PLAN_IDS", "53")
	if _, _, err := settings(); err == nil {
		t.Fatal("checkout in sandbox")
	}
	t.Setenv("STUDIO_FREEMIUS_SANDBOX", "false")
	if !allowCheckout {
		if _, _, err := settings(); err == nil {
			t.Fatal("checkout in preview")
		}
		return
	}
	h, _ := newHandler(t, db, p)
	v := call(t, h, "", "", 200)
	if v.Tier != plans.Free || len(v.Checkouts) != 1 || v.Checkouts[plans.Max] != "https://checkout.freemius.com/product/23/plan/53/" {
		t.Fatal("unexpected direct offer")
	}
}
