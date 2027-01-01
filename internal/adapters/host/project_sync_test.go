//go:build !commercial

package host

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/elcomware/verso/internal/adapters/accountbridge"
	"github.com/elcomware/verso/internal/adapters/accounts"
	"github.com/elcomware/verso/internal/adapters/native"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
	"github.com/elcomware/verso/internal/testsupport/google"
)

func wire(t *testing.T, v any) string {
	t.Helper()
	data, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}
func decodeSync[T any](t *testing.T, s string) T {
	t.Helper()
	var v T
	if err := json.Unmarshal([]byte(s), &v); err != nil {
		t.Fatalf("%v: %.140s", err, s)
	}
	return v
}
func (d *testDevice) transfer(method, path, body, state string, match int64) string {
	d.t.Helper()
	headers := map[string]string{"Content-Type": "application/json", generationHeader: d.generation}
	if match > 0 {
		headers["If-Match"] = strconv.FormatInt(match, 10)
	}
	r, err := native.Dispatch(context.Background(), d.h, method, "/api/"+path, body, headers)
	expected := 200
	if method == "DELETE" {
		expected = 204
	}
	if err != nil || r.Status != expected || r.Headers["X-Studio-Sync"] != state {
		d.t.Fatalf("%s %s expected %s: %v %d %v %.140s", method, path, state, err, r.Status, r.Headers, r.Body)
	}
	return r.Body
}

func TestProjectSyncAndroidLinuxWeb(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })

	host, err := accounts.New(db, nil)
	if err == nil {
		err = accounts.ConfigureGoogle(host, testgoogle.ClientID, testgoogle.Secret, testgoogle.Callback)
	}
	if err != nil {
		t.Fatal(err)
	}
	if err = accounts.ConfigureAccess(host, 3, true); err != nil {
		t.Fatal(err)
	}
	var offline, lostACK atomic.Bool
	var attempts atomic.Int64
	authority := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "PUT" {
			attempts.Add(1)
		}
		if offline.Load() {
			w.WriteHeader(503)
			return
		}
		if r.Method == "PUT" && lostACK.Swap(false) {
			host.ServeHTTP(httptest.NewRecorder(), r)
			w.WriteHeader(503)
			return
		}
		host.ServeHTTP(w, r)
	}))
	t.Cleanup(authority.Close)
	email := "owner@example.org"
	launch := func(dir, name, user string) *testDevice {
		t.Helper()
		h, stop, err := accountbridge.New(accountbridge.Config{Open: openStudio, Mobile: name == "android", Origin: authority.URL, Directory: dir, Device: name})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(stop)
		d := &testDevice{t, h, stop, ""}
		d.call("GET", "billing", "", 200)
		if user != "" {
			d.login(user, host)
		}
		return d
	}
	phoneDir := t.TempDir()
	phone := launch(phoneDir, "android", email)
	linux := launch(t.TempDir(), "linux", email)
	web := launch(t.TempDir(), "web", email)
	other := launch(t.TempDir(), "web", "other@example.org")
	guest := launch(t.TempDir(), "web", "")
	doc := project.Project{ID: "post", Schema: 2, Name: "Android draft", Locale: "fr", Format: "portrait", Pages: []project.Page{{
		Timing: &project.Timing{Effect: "None", Phase: "In", Ease: "Linear", Seconds: 1, Scale: 100, Brightness: 100, Contrast: 100, Saturation: 100, Speed: 1, Keys: []project.ScaleKey{}, Source: &project.VideoSource{Asset: "original", Seconds: 10}},
		ID:     "cover", Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver",
		EN: project.Copy{Title: "First"}, FR: project.Copy{Title: "Édition"},
	}}}
	list := func(d *testDevice, state string) []project.Summary {
		return decodeSync[[]project.Summary](t, d.transfer("GET", "projects", "", state, 0))
	}
	load := func(d *testDevice) project.Project {
		return decodeSync[project.Project](t, d.call("GET", "projects/post", "", 200))
	}
	save := func(d *testDevice, doc project.Project, state string) {
		d.transfer("PUT", "projects/post", wire(t, doc), state, 0)
	}
	consent := func(d *testDevice, rev int64, enable bool, state string) {
		ans := d.transfer("POST", "project-sync/post", fmt.Sprintf(`{"enabled":%t,"revision":%d}`, enable, rev), state, 0)
		info := decodeSync[projectsync.Info](t, ans)
		if info.Enabled != enable || string(info.State) != state || info.Revision != rev {
			t.Fatal(ans)
		}
	}
	save(phone, doc, "local")
	info := decodeSync[projectsync.Info](t, phone.call("GET", "project-sync/post", "", 200))
	if info.Bytes <= 0 || info.Revision != 1 || info.Enabled || info.State != "local" {
		t.Fatalf("bad local inventory %+v", info)
	}
	phone.call("POST", "project-sync/post", `{"enabled":true,"revision":2}`, 409)
	phone.call("POST", "project-sync/post", `{"enabled":true}`, 400)
	guest.call("POST", "project-sync/post", `{"revision":1,"enabled":true}`, 404)
	if len(list(linux, "synced")) != 0 {
		t.Fatal("transferred local-only project")
	}
	const path = "project-sources/post/video-original/"
	phone.call("GET", path+"-1", "", 404)
	consent(phone, 1, true, "synced")
	first := bytes.Repeat([]byte{99}, projectsync.Chunk)
	last := []byte("test source tail")
	a, b := sha256.Sum256(first), sha256.Sum256(last)
	sum := sha256.Sum256(append(a[:], b[:]...))
	piece := projectsync.Piece{Metadata: projectsync.Metadata{MIME: "video/webm", Hash: hex.EncodeToString(sum[:]), Size: len(first) + len(last)}, Data: first}
	phone.call("PUT", "project-sources/post/video-unknown/0", wire(t, piece), 404)
	// Exercise the real quota calculation without allocating a gigabyte.
	if _, err = db.Exec(`INSERT INTO source_pieces SELECT account,id,'reserved',0,'{"size":1073741824}',X'11',X'' FROM account_projects WHERE id='post'`); err != nil {
		t.Fatal(err)
	}
	phone.call("PUT", path+"0", wire(t, piece), 413)
	phone.call("GET", path+"-1", "", 404)
	if _, err = db.Exec("DELETE FROM source_pieces WHERE slot='reserved'"); err != nil {
		t.Fatal(err)
	}
	lostACK.Store(true)
	phone.call("PUT", path+"0", wire(t, piece), 503)
	if decodeSync[projectsync.Piece](t, phone.call("GET", path+"-1", "", 200)).Next != 1 {
		t.Fatal("lost acknowledged offset")
	}
	phone.transfer("PUT", path+"0", wire(t, piece), "", 0)
	phone.call("GET", path+"0", "", 404)
	piece.Data = []byte("bad source bytes")
	phone.call("PUT", path+"1", wire(t, piece), 400)
	piece.Data = last
	phone.transfer("PUT", path+"1", wire(t, piece), "", 0)
	piece.Data = bytes.Repeat([]byte{88}, projectsync.Chunk)
	phone.call("PUT", path+"0", wire(t, piece), 409)
	other.call("GET", path+"0", "", 404)

	if len(list(other, "synced")) != 0 {
		t.Fatal("another account saw a project")
	}
	other.call("GET", "projects/post", "", 404)
	if len(list(linux, "synced")) != 1 {
		t.Fatal("missing Linux project")
	}
	if got := decodeSync[projectsync.Piece](t, linux.transfer("GET", path+"0", "", "", 0)); !bytes.Equal(got.Data, first) {
		t.Fatal("first piece changed")
	}
	// Soundtrack and voice are immutable, independent slots. Only the mix
	// travels back with the bytes. Upload consent is specific to this send.
	for i, slot := range []string{"audio", "voice"} {
		location := "project-sources/post/" + slot + "/0"
		samples := bytes.Repeat([]byte{byte(1 + i)}, 32)
		chunk := sha256.Sum256(samples)
		digest := sha256.Sum256(chunk[:])
		track := projectsync.Piece{
			Metadata: projectsync.Metadata{
				AudioMix: projectsync.AudioMix{Approved: true, Start: float64(i), TrimStart: .25, TrimEnd: .5, FadeIn: .1, FadeOut: .4},
				MIME:     "audio/wav", Size: len(samples), Hash: hex.EncodeToString(digest[:]), Gain: .5, Muted: i == 1,
			}, Data: samples,
		}
		phone.call("PUT", location, wire(t, track), 400)
		track.ShareAudio = true
		phone.transfer("PUT", location, wire(t, track), "", 0)
		other.call("GET", location, "", 404)
		got := decodeSync[projectsync.Piece](t, linux.transfer("GET", location, "", "", 0))
		if got.Metadata != track.Metadata || got.ShareAudio || !bytes.Equal(got.Data, samples) {
			t.Fatalf("%s track or permissions changed", slot)
		}
		track.FadeIn = .8
		phone.call("PUT", location, wire(t, track), 409)
	}
	checkAudioMix(t, phone, linux, other)
	v := load(linux)
	if v.Pages[0].FR.Title != "Édition" {
		t.Fatal("content missing")
	}
	v.Name = "Linux edit"
	save(linux, v, "synced")
	if len(list(web, "synced")) != 1 || load(web).Name != v.Name {
		t.Fatal("web did not resume Linux edit")
	}
	if m := decodeSync[projectsync.MixManifest](t, web.call("GET", "project-sources/post/mix/0", "", 200)); !m.Published || len(m.Tracks) != 11 {
		t.Fatal("a saved project edit lost the active mix")
	}
	phone.call("GET", "project-sources/post/mix/0", "", 409)
	if got := decodeSync[projectsync.Piece](t, web.transfer("GET", path+"1", "", "", 0)); !bytes.Equal(got.Data, last) {
		t.Fatal("last piece changed")
	}
	if list(phone, "synced")[0].Name != v.Name {
		t.Fatal("phone did not resume Linux edit")
	}
	// A failed connection must leave a locally durable draft, including after restart.
	if _, err = db.Exec("UPDATE workspace_memberships SET role='editor' WHERE account=(SELECT id FROM accounts WHERE email=?)", email); err != nil {
		t.Fatal(err)
	}
	phone.call("GET", "billing", "", 200)
	attemptsBefore := attempts.Load()
	offline.Store(true)
	v = load(phone)
	v.Name = "Phone offline"
	save(phone, v, "pending")
	phone.stop()
	phone = launch(phoneDir, "android", "")
	if load(phone).Name != v.Name {
		t.Fatal("lost offline edit")
	}
	if state := decodeSync[projectsync.Info](t, phone.call("GET", "project-sync/post", "", 200)); !state.Enabled || state.State != projectsync.Pending {
		t.Fatalf("offline restart hid pending editor work: %+v", state)
	}
	phone.call("POST", "project-sync/post", "{}", 403)
	phone.call("POST", "deliveries", "{}", 403)
	phone.call("PUT", path+"0", "{}", 403)
	phone.call("PUT", "project-sources/post/mix/0", "{}", 403)
	v = load(phone)
	save(phone, v, "pending")
	if attempts.Load() != attemptsBefore {
		t.Fatal("offline editor attempted an upload")
	}
	offline.Store(false)
	if _, err = db.Exec("UPDATE workspace_memberships SET role='owner' WHERE account=(SELECT id FROM accounts WHERE email=?)", email); err != nil {
		t.Fatal(err)
	}
	list(phone, "synced")
	list(phone, "synced")
	var replayRev int64
	if err = db.QueryRow("SELECT revision FROM account_projects WHERE id='post'").Scan(&replayRev); err != nil || replayRev != 3 {
		t.Fatalf("replayed twice, expected one new revision: %v / %v", replayRev, err)
	}
	if list(web, "synced")[0].Name != v.Name {
		t.Fatal("offline edit never arrived")
	}
	stale := load(web)
	v = load(phone)
	v.Name = "Current phone"
	lostACK.Store(true)
	save(phone, v, "pending")
	if len(list(phone, "synced")) != 1 {
		t.Fatal("lost ACK created duplicate")
	}
	stale.Name = "Concurrent web"
	save(web, stale, "conflict")
	if list(web, "conflict")[0].Name != stale.Name {
		t.Fatal("lost conflict")
	}
	if meta := decodeSync[projectsync.Info](t, web.call("GET", "project-sync/post", "", 200)); meta.State != "conflict" {
		t.Fatal("conflict not visible in project settings")
	}
	web.call("POST", "project-sync", `{"overwrite":true}`, 400)
	web.transfer("POST", "project-sync", "{}", "synced", 0)
	all := list(linux, "synced")
	if len(all) != 2 || load(linux).Name != v.Name || !strings.Contains(wire(t, all), "Concurrent web (conflict copy)") {
		t.Fatal(all)
	}
	v = load(phone)
	consent(phone, v.Revision, false, "local")
	phone.call("GET", path+"-1", "", 404)
	v.Name = "Personal copy"
	save(phone, v, "local")
	if list(phone, "synced")[0].Name != "Personal copy" {
		t.Fatal("paused project overwritten")
	}
	list(linux, "synced")
	if load(linux).Name == v.Name {
		t.Fatal("paused project uploaded")
	}
	linux.transfer("DELETE", "projects/post", "", "synced", load(linux).Revision)
	if len(list(web, "synced")) != 1 {
		t.Fatal("delete not synced")
	}
	web.call("GET", "projects/post", "", 404)
	var remaining int
	if err := db.QueryRow("SELECT (SELECT count(*) FROM source_pieces WHERE project='post')+(SELECT count(*) FROM source_mixes WHERE project='post')").Scan(&remaining); err != nil || remaining != 0 {
		t.Fatal("deleted source retained")
	}
	if load(phone).Name != v.Name {
		t.Fatal("deleted paused project")
	}
	// Same project ID in another account remains independent.
	doc.Name = "Private"
	save(other, doc, "local")
	consent(other, 1, true, "synced")
	if m := decodeSync[projectsync.MixManifest](t, other.call("GET", "project-sources/post/mix/0", "", 200)); m.Published || len(m.Tracks) != 0 || m.Tracks == nil {
		t.Fatal("mix crossed accounts")
	}
	if len(list(web, "synced")) != 1 || load(other).Name != doc.Name {
		t.Fatal("owner identity lost")
	}
	if _, err = db.Exec("DELETE FROM sessions WHERE account=(SELECT id FROM accounts WHERE email='other@example.org')"); err != nil {
		t.Fatal(err)
	}
	before := attempts.Load()
	draft := load(other)
	draft.Name = "Revoked"
	save(other, draft, "pending")
	if before != attempts.Load() {
		t.Fatal("sent draft after authority rejected the session")
	}
	other.call("GET", "projects", "", 403)
	other.call("GET", "projects/other", "", 403)
	other.call("PUT", "projects/other", "{}", 403)
	other.call("DELETE", "projects/post", "", 403)
	other.call("GET", "kits", "", 403)
	other.call("GET", "deliveries", "", 403)
	other.call("PUT", path+"0", wire(t, piece), 403)
	retry := load(other)
	retry.Name = "Still private"
	save(other, retry, "local")
	if attempts.Load() != before || load(other).Name != retry.Name {
		t.Fatal("revoked session attempted another upload or discarded an offline edit")
	}
	other.call("GET", "billing", "", 409)
	if err = db.QueryRow("SELECT revision FROM account_projects p JOIN accounts a ON a.id=p.account WHERE a.email='other@example.org' AND p.id='post'").Scan(&replayRev); err != nil || replayRev != 1 {
		t.Fatalf("revoked session changed cloud document: %v / %v", replayRev, err)
	}
}

type accountProbeFixture struct{ ready atomic.Bool }

func (f *accountProbeFixture) RoundTrip(r *http.Request) (*http.Response, error) {
	if f.ready.Load() && r.Method == "GET" && r.URL.String() == "https://accounts.example.org/v1/google/status" && r.Header.Get("Authorization") == "" && r.Header.Get("Cookie") == "" {
		w := httptest.NewRecorder()
		w.Header().Set("Content-Type", "application/json")
		w.WriteString(`{"enabled":true,"drive":false,"linked":false}`)
		return w.Result(), nil
	}
	return nil, fmt.Errorf("offline fixture")
}

func TestAlphaServerSettingRetainsGuestAndRejectsOldGeneration(t *testing.T) {
	previous := http.DefaultTransport
	probe := &accountProbeFixture{}
	http.DefaultTransport = probe
	t.Cleanup(func() { http.DefaultTransport = previous })
	dir := t.TempDir()
	t.Setenv("STUDIO_ACCOUNT_URL", "")
	t.Setenv("STUDIO_PUBLISHER_ACCOUNT_ID", "")
	t.Setenv("STUDIO_FREEMIUS_PRODUCT_ID", "")
	t.Setenv("STUDIO_FREEMIUS_PRO_PLAN_IDS", "")
	launch := func() *testDevice {
		h, stop, err := fixtureHost().studioHandler(dir)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(stop)
		return &testDevice{t, h, stop, ""}
	}
	d := launch()
	call := func(method, path, body string, want int) native.Reply {
		t.Helper()
		r, err := native.Dispatch(t.Context(), d.h, method, "/api/"+path, body, map[string]string{"Content-Type": "application/json", generationHeader: d.generation})
		if err != nil || r.Status != want {
			t.Fatalf("%s %s %d: %v %.180s", method, path, r.Status, err, r.Body)
		}
		return r
	}
	doc := project.Project{ID: "guest", Schema: 2, Name: "Never upload", Locale: "en", Format: "square", Pages: []project.Page{{
		ID: "page", Duration: 3, Zoom: 100, Size: 88, Align: "left", Logo: "none", Accent: "silver",
	}}}
	call("PUT", "projects/guest", wire(t, doc), 200)
	for _, value := range []string{"http://127.0.0.1:7892", "https://user@example.org", "https://host.invalid?x=1", "https://host.invalid/other", "https://host.invalid/#test", "not a host"} {
		call("POST", "account/server", wire(t, map[string]string{"origin": value}), 400)
	}
	const origin = "https://accounts.example.org"
	const request = `{"origin":"https://accounts.example.org/"}`
	call("POST", "account/server", request, 503)
	if !strings.Contains(call("GET", "projects", "", 200).Body, "Never upload") {
		t.Fatal("failed probe lost guest data")
	}
	probe.ready.Store(true)
	call("POST", "account/server", request, 200)
	probe.ready.Store(false)
	d.stop()
	d = launch()
	settings := call("GET", "billing", "", 200)
	d.generation = settings.Headers[generationHeader]
	if d.generation == "" || settings.Headers["X-Studio-Server"] != origin || !strings.Contains(settings.Body, `"signedIn":false`) {
		t.Fatalf("account settings missing: %+v", settings)
	}
	if !strings.Contains(call("GET", "projects", "", 200).Body, "Never upload") {
		t.Fatal("lost original guest data")
	}
	call("POST", "account/server", `{"origin":""}`, 200)
	call("GET", "projects", "", 409)
	d.generation = ""
	if !strings.Contains(call("GET", "projects", "", 200).Body, "Never upload") {
		t.Fatal("disconnected guest not restored")
	}
}

// Exercise a full handoff through both HTTP boundaries, including the
// existing individual originals and the editor on a different device.
func checkAudioMix(t *testing.T, phone, linux, other *testDevice) {
	t.Helper()
	const base = "project-sources/post/"
	const mix = base + "mix/0"
	inspect := func() projectsync.MixManifest {
		t.Helper()
		m := decodeSync[projectsync.MixManifest](t, linux.call("GET", mix, "", 200))
		if !m.Valid(false) {
			t.Fatal("invalid account mix")
		}
		return m
	}
	legacy := inspect()
	if legacy.Published || len(legacy.Tracks) != 2 {
		t.Fatal("legacy recordings weren't kept separate")
	}
	other.call("GET", mix, "", 404)
	phone.call("PUT", mix, `{"version":"`+legacy.Version+`","shareAudio":true}`, 400)
	phone.call("PUT", mix, wire(t, legacy), 400)

	makeTrack := func(i int, data []byte) projectsync.Piece {
		h := sha256.New()
		for lenLeft := data; len(lenLeft) > 0; {
			chunk := min(len(lenLeft), projectsync.Chunk)
			sum := sha256.Sum256(lenLeft[:chunk])
			h.Write(sum[:])
			lenLeft = lenLeft[chunk:]
		}
		return projectsync.Piece{Metadata: projectsync.Metadata{
			Name: fmt.Sprintf("Scène %d.wav", i), Hash: hex.EncodeToString(h.Sum(nil)), Size: len(data), MIME: "audio/wav", Gain: float64(i) / 12, Muted: i%2 == 1,
			AudioMix: projectsync.AudioMix{Approved: true, Start: float64(i), TrimStart: float64(i) * .05, TrimEnd: float64(i) * .03, FadeIn: float64(i) * .02, FadeOut: float64(i) * .04, PolarityInverted: projectsync.InvertedPolarity(i%3 == 1)},
		}, ShareAudio: true, Data: data[:min(len(data), projectsync.Chunk)]}
	}
	slots := []string{"audio", "voice", "effects", "audio-2", "voice-2", "effects-2", "audio-3", "voice-3", "effects-3", "audio-4", "voice-4", "effects-4"}
	request := projectsync.MixManifest{Version: legacy.Version, ShareAudio: true}
	for i, slot := range slots {
		p := makeTrack(i, []byte{byte(i), 0, 1, 2})
		path := base + "pending-" + slot + "/"
		request.Tracks = append(request.Tracks, projectsync.MixTrack{Slot: slot, Metadata: p.Metadata})
		if i == 0 {
			old := makeTrack(9, []byte("unfinished batch"))
			phone.call("PUT", path+"0", wire(t, old), 200)
			phone.call("PUT", path+"0", wire(t, p), 409)
			p.ReplacePending = strings.Repeat("0", 64)
			phone.call("PUT", path+"0", wire(t, p), 409)
			p.ReplacePending = old.Hash
		}
		if i == 11 {
			phone.call("PUT", mix, wire(t, request), 409)
			if inspect().Version != legacy.Version {
				t.Fatal("missing last track replaced working tracks")
			}
		}
		phone.call("PUT", path+"0", wire(t, p), 200)
		if got := decodeSync[projectsync.Piece](t, phone.call("GET", path+"-1", "", 200)); got.Next != 1 || got.Metadata != p.Metadata {
			t.Fatal("pending upload cursor")
		}
		linux.call("GET", path+"0", "", 400)
	}
	if inspect().Version != legacy.Version {
		t.Fatal("staged mix was exposed")
	}
	invalid := request
	invalid.Tracks = append(invalid.Tracks, invalid.Tracks[0])
	phone.call("PUT", mix, wire(t, invalid), 400)
	invalid.Tracks = []projectsync.MixTrack{request.Tracks[0], request.Tracks[0]}
	phone.call("PUT", mix, wire(t, invalid), 400)
	phone.call("PUT", mix, wire(t, request), 200)
	phone.call("PUT", mix, wire(t, request), 200) // retry a lost acknowledgement
	got := inspect()
	if !got.Published || len(got.Tracks) != 12 {
		t.Fatal("whole mix wasn't published")
	}
	for i, track := range got.Tracks {
		p := decodeSync[projectsync.Piece](t, linux.call("GET", base+track.Slot+"/0", "", 200))
		if track != request.Tracks[i] || p.Metadata != track.Metadata || p.ShareAudio || !bytes.Equal(p.Data, []byte{byte(i), 0, 1, 2}) {
			t.Fatalf("track %s changed", track.Slot)
		}
	}

	// Change the mix, drop the last track, replace music and verify that
	// interrupted uploads and stale commits keep the previous mix intact.
	data := bytes.Repeat([]byte{77}, projectsync.Chunk+10)
	updated := makeTrack(8, data)
	phone.call("PUT", base+"pending-audio/0", wire(t, updated), 200)
	changes := projectsync.MixManifest{Version: got.Version, Tracks: got.Tracks[:11], ShareAudio: true}
	changes.Tracks[0].Metadata = updated.Metadata
	changes.Tracks[1].Muted = false
	changes.Tracks[2].Name = "New effects.wav"
	changes.Tracks[2].Gain = .27
	changes.Tracks[6].Start = 4.25
	phone.call("PUT", mix, wire(t, changes), 409)
	if inspect().Version != got.Version {
		t.Fatal("partial upload changed published mix")
	}
	updated.Data = data[projectsync.Chunk:]
	phone.call("PUT", base+"pending-audio/1", wire(t, updated), 200)
	phone.call("PUT", mix, wire(t, changes), 200)
	linux.call("GET", base+"effects-4/-1", "", 404)
	linux.call("PUT", mix, wire(t, request), 409)
	check := inspect()
	if check.Version == got.Version || check.Version != projectsync.NewMix(changes.Tracks, true).Version {
		t.Fatal("stale edit overwrote the new mix")
	}
}
