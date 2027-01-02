package accountbridge

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/google/drive"
	"github.com/elcomware/verso/internal/infrastructure/google/nativegoogle"
	features "github.com/elcomware/verso/internal/infrastructure/release"

	_ "modernc.org/sqlite"
)

// Device profiles are local to the OS user. The only way to open a different
// profile is through a completed, verified Google flow. No account server
// token, organisation membership or billing grant is minted here.
type deviceProfile struct {
	ID    string `json:"id"`
	Email string `json:"email"`
}

type consent interface {
	Poll() (nativegoogle.Identity, bool, error)
	Cancel()
}

type deviceAccess struct {
	standalone, connections bool
	profile                 deviceProfile
	begin                   func(bool) (string, consent, error)
	pending                 consent
	requestDrive            bool
	client                  *drive.Client
	expires                 time.Time
}

func (d *deviceAccess) cancel() {
	if d.pending != nil {
		d.pending.Cancel()
		d.pending = nil
	}
	d.requestDrive = false
}

func (d *deviceAccess) disconnect() {
	d.cancel()
	d.client, d.expires = nil, time.Time{}
}

func (d *deviceAccess) linked() bool {
	return d.profile.ID != "" && d.client != nil && d.expires.After(time.Now())
}

// Derive the same opaque identifier for the same verified Google subject on
// each installation. Email is display metadata and may change or be reassigned.
func profileID(subject string) string {
	sum := sha256.Sum256([]byte("studio-device-google-v1\x00" + subject))
	return hex.EncodeToString(sum[:16])
}

func validDisplay(s string) bool {
	return s != "" && len(s) <= 512 && utf8.ValidString(s) && strings.TrimSpace(s) == s && strings.IndexFunc(s, unicode.IsControl) < 0
}

const deviceIndex = "google-profile.db"

func readDeviceProfile(dir string) (deviceProfile, error) {
	path := filepath.Join(dir, deviceIndex)
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		return deviceProfile{}, nil
	}
	if err != nil || !info.Mode().IsRegular() {
		return deviceProfile{}, errors.New("invalid device profile index")
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return deviceProfile{}, err
	}
	defer db.Close()
	var p deviceProfile
	err = db.QueryRow("SELECT id,email FROM local_selection WHERE slot=1").Scan(&p.ID, &p.Email)
	if errors.Is(err, sql.ErrNoRows) {
		return deviceProfile{}, nil
	}
	if err != nil || !validID.MatchString(p.ID) || !validDisplay(p.Email) {
		return deviceProfile{}, errors.New("invalid device profile")
	}
	return p, nil
}

func (p deviceProfile) store(dir string) error {
	db, err := sql.Open("sqlite", filepath.Join(dir, deviceIndex))
	if err != nil {
		return err
	}
	defer db.Close()
	_, err = db.Exec(`CREATE TABLE IF NOT EXISTS local_selection(
		slot INTEGER PRIMARY KEY CHECK(slot=1), id TEXT NOT NULL, email TEXT NOT NULL
	)`)
	if err != nil {
		return err
	}
	if p.ID == "" {
		_, err = db.Exec("DELETE FROM local_selection WHERE slot=1")
	} else {
		_, err = db.Exec("INSERT OR REPLACE INTO local_selection(slot,id,email) VALUES(1,?,?)", p.ID, p.Email)
	}
	return err
}

// Local supports installations without an account server. A trusted private web
// server retains its original guest handlers and uses the hosted flow separately.
func Local(c Config) (http.Handler, func(), error) {
	if c.Open == nil || c.Directory == "" || c.Origin != "" || c.PublisherID != "" {
		return nil, nil, errors.New("invalid device profile configuration")
	}
	switch c.Device {
	case "linux", "darwin", "windows", "android", "ios":
	case "Web":
		return Standalone(c, true)
	default:
		return c.Open(c.Directory, true, nil, nil)
	}
	if !c.Features.Enabled(features.Google) {
		// Keep the Google selection on disk for a build which supports it.
		// Do not give the restored guest installation-wide credentials.
		return Standalone(c, false)
	}
	var begin func(bool) (string, consent, error)
	if nativegoogle.Enabled() {
		begin = func(drive bool) (string, consent, error) { return nativegoogle.Begin(drive) }
	}
	return newDevice(c, begin)
}

// Standalone keeps the existing guest handlers and direct license when Google
// is unavailable. The personal workspace alone may use configured channels.
func Standalone(c Config, connections bool) (http.Handler, func(), error) {
	if !c.Features.Enabled(features.Teams) {
		return c.Open(c.Directory, connections, nil, nil)
	}
	b := &bridge{config: c, device: &deviceAccess{standalone: true, connections: connections}}
	if err := b.selectDevice(deviceProfile{}); err != nil {
		return nil, nil, err
	}
	return b, b.close, nil
}

// Older local tools do not send generation headers. Their only valid target
// remains the original, standalone guest store.
func (b *bridge) unscopedGuest(supplied string) bool {
	return supplied == "" && b.device != nil && b.device.standalone && b.active.localOrg == nil
}

func newDevice(c Config, begin func(bool) (string, consent, error)) (http.Handler, func(), error) {
	p, err := readDeviceProfile(c.Directory)
	if err != nil {
		return nil, nil, err
	}
	if begin == nil && p.ID == "" {
		return Standalone(c, true)
	}
	b := &bridge{config: c, device: &deviceAccess{begin: begin, connections: c.directDesktop()}}
	if err := b.selectDevice(p); err != nil {
		return nil, nil, err
	}
	return b, b.close, nil
}

func (c Config) directDesktop() bool {
	return c.InstallationTier != nil && !c.Mobile && c.Features.Enabled(features.Plans) &&
		(c.Device == "linux" || c.Device == "darwin" || c.Device == "windows")
}

func (c Config) localTier(ctx context.Context) plans.Tier {
	if c.directDesktop() {
		if tier := c.InstallationTier(ctx); tier.Paid() {
			return tier.Public()
		}
	}
	return plans.Free
}

func (c Config) deviceRules(p deviceProfile) plans.Source {
	if p.ID != "" {
		return func(ctx context.Context) plans.Rules {
			r := c.Build.Apply(c.localTier(ctx), nil)
			// A local Google identity never carries a publisher grant.
			r["publish.automatic"], r["publish.now"] = 0, 0
			return r
		}
	}
	return nil
}

// The installation write lock serialises login, logout and server selection.
// Verify the new database opens and persist the new selection before releasing
// the old worker. Failure leaves all prior work and the current view intact.
func (b *bridge) selectDevice(p deviceProfile) error {
	dir := profileRoot(b.config.Directory, p)
	local, err := b.restoredClient(dir)
	if err != nil {
		return err
	}
	api, stop, err := b.config.Open(spaceRoot(dir, local), b.device.connections && p.ID == "" && local == nil, b.config.deviceRules(p), nil)
	if err != nil {
		return err
	}
	if b.active != nil {
		if err := p.store(b.config.Directory); err != nil {
			stop()
			return err
		}
		_ = b.abandonRestore()
		b.active.transfer.stop()
		b.active.stop()
	}
	b.device.disconnect()
	b.device.profile = p
	b.active = &workspace{localOrg: local, generation: rand.Text(), api: api, stop: stop}
	return nil
}

func (b *bridge) deviceReport(w http.ResponseWriter, ctx context.Context) {
	if b.localEnabled() {
		b.localHeader(w)
	}
	d := b.device
	out := map[string]any{
		"localGoogle": true, "accountEnabled": false, "signedIn": false,
		"tier": b.config.localTier(ctx), "configured": b.config.directDesktop(), "device": b.config.Device,
		"preview": !b.config.directDesktop() && !b.config.Commercial && d.profile.ID == "",
	}
	if d.profile.ID != "" {
		out["localProfile"] = d.profile
	}
	w.Header().Set(workspaceHeader, b.active.generation)
	reply(w, 200, out)
}

// Direct licensing owns its existing billing API for all profiles. Append
// only local session metadata so switching profiles or refreshing a licence
// never loses the identity that isolates this device's project storage.
type billingResponse struct {
	bytes.Buffer
	header http.Header
	code   int
}

func (r *billingResponse) Header() http.Header  { return r.header }
func (r *billingResponse) WriteHeader(code int) { r.code = code }

func (b *bridge) deviceBilling(w http.ResponseWriter, r *http.Request) {
	v := &billingResponse{header: make(http.Header), code: 200}
	b.active.api.ServeHTTP(v, r)
	var report map[string]json.RawMessage
	if json.Unmarshal(v.Bytes(), &report) != nil || report == nil {
		fail(w, 503)
		return
	}
	if b.localEnabled() {
		b.localHeader(w)
	}
	report["localGoogle"] = json.RawMessage("true")
	report["accountEnabled"] = json.RawMessage("false")
	report["signedIn"] = json.RawMessage("false")
	report["device"], _ = json.Marshal(b.config.Device)
	if b.device.profile.ID != "" {
		report["localProfile"], _ = json.Marshal(b.device.profile)
	}
	reply(w, v.code, report)
}

func (b *bridge) deviceAPI(w http.ResponseWriter, r *http.Request) {
	d := b.device
	path := r.URL.Path
	if d.standalone {
		b.active.api.ServeHTTP(w, r)
		return
	}
	switch {
	case b.config.directDesktop() && ((path == "/api/billing" && r.Method == "GET") ||
		((path == "/api/billing/activate" || path == "/api/billing/deactivate") && r.Method == "POST")):
		b.deviceBilling(w, r)
		return
	case path == "/api/billing" && r.Method == "GET":
		b.deviceReport(w, r.Context())
		return
	case path == "/api/drive" || strings.HasPrefix(path, "/api/drive/"):
		b.driveAPI(w, r)
		return
	case !strings.HasPrefix(path, googlePrefix) && path != "/api/account/logout":
		if strings.HasPrefix(path, "/api/account/") {
			http.NotFound(w, r)
			return
		}
		b.active.api.ServeHTTP(w, r)
		return
	}
	if r.URL.RawPath != "" || r.URL.RawQuery != "" || r.URL.ForceQuery {
		fail(w, 400)
		return
	}
	if path == googlePrefix+"status" && r.Method == "GET" {
		reply(w, 200, map[string]bool{
			"enabled": d.begin != nil, "local": true,
			// Consent can still be disconnected after a subscription expires.
			"linked": d.profile.ID != "", "drive": d.linked() && b.config.Features.Enabled(features.Drive),
		})
		return
	}
	kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024))
	var in map[string]string
	if r.Method != "POST" || kind != "application/json" || dec.Decode(&in) != nil || in == nil ||
		dec.Decode(new(any)) != io.EOF || path != googlePrefix+"start" && len(in) != 0 {
		fail(w, 400)
		return
	}
	switch path {
	case "/api/account/logout":
		if d.profile.ID == "" {
			fail(w, 409)
			return
		}
		if err := b.selectDevice(deviceProfile{}); err != nil {
			fail(w, 500)
			return
		}
		nativegoogle.SignedOut()
		b.deviceReport(w, r.Context())
		return
	case googlePrefix + "cancel":
		d.cancel()
	case googlePrefix + "disconnect":
		d.disconnect()
		b.active.transfer.stop()
	case googlePrefix + "start":
		drive := in["mode"] == "drive"
		if len(in) != 1 || !drive && in["mode"] != "login" || drive != (d.profile.ID != "") {
			fail(w, 400)
			return
		}
		if drive && !b.localDriveAllowed(r.Context()) {
			fail(w, 403)
			return
		}
		if d.begin == nil {
			fail(w, 503)
			return
		}
		d.cancel()
		address, flow, err := d.begin(drive)
		if err != nil || flow == nil {
			fail(w, 503)
			return
		}
		if address != "" || !b.config.Mobile {
			u, err := url.Parse(address)
			if err != nil || u.Scheme != "https" || u.Host != "accounts.google.com" || u.User != nil || u.EscapedPath() != "/o/oauth2/v2/auth" || u.Fragment != "" || u.Query().Get("state") == "" {
				flow.Cancel()
				fail(w, 503)
				return
			}
		}
		d.pending, d.requestDrive = flow, drive
		reply(w, 200, map[string]any{"url": address, "native": address == ""})
		return
	case googlePrefix + "finish":
		b.finishDevice(w, r.Context())
		return
	default:
		http.NotFound(w, r)
		return
	}
	reply(w, 200, map[string]bool{"ok": true})
}

func (b *bridge) finishDevice(w http.ResponseWriter, ctx context.Context) {
	d := b.device
	if d.pending == nil {
		fail(w, 409)
		return
	}
	id, done, err := d.pending.Poll()
	if !done && err == nil {
		reply(w, 202, map[string]bool{"pending": true})
		return
	}
	wantDrive := d.requestDrive
	d.cancel()
	if err != nil || !done || !validDisplay(id.Subject) || !validDisplay(id.Email) {
		fail(w, 401)
		return
	}
	profile := deviceProfile{ID: profileID(id.Subject), Email: id.Email}
	if wantDrive {
		if d.profile.ID != profile.ID || !id.ExpiresAt.After(time.Now()) || !b.localDriveAllowed(ctx) {
			fail(w, 403)
			return
		}
		space, name := profile.ID, "Personal"
		if o := b.active.localOrg; o != nil {
			space, name = o.ID, o.Name
		}
		client, err := drive.New(id.AccessToken, id.Subject, profile.ID, space, name)
		if err != nil {
			fail(w, 403)
			return
		}
		b.active.transfer.stop()
		d.client, d.expires = client, id.ExpiresAt
		reply(w, 200, map[string]bool{"ok": true})
		return
	}
	if d.profile.ID != "" {
		fail(w, 409)
		return
	}
	if err := b.selectDevice(profile); err != nil {
		fail(w, 500)
		return
	}
	b.deviceReport(w, ctx)
}
