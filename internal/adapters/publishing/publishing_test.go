package publishing

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
	_ "modernc.org/sqlite"
)

func photo(t *testing.T, kind string) string {
	t.Helper()
	buf := new(bytes.Buffer)
	img := image.NewRGBA(image.Rect(0, 0, 2, 2))
	var err error
	if kind == "png" {
		err = png.Encode(buf, img)
	} else {
		err = jpeg.Encode(buf, img, nil)
	}
	if err != nil {
		t.Fatal(err)
	}
	return "data:image/" + kind + ";base64," + base64.StdEncoding.EncodeToString(buf.Bytes())
}

func database(t *testing.T, path string) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	if err = publishingdb.New(db).Migrate(); err != nil {
		t.Fatal(err)
	}
	return db
}

func api(t *testing.T, mux http.Handler, method, path string, body any, expected int) string {
	t.Helper()
	data, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(method, path, bytes.NewReader(data))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != expected || !json.Valid(w.Body.Bytes()) || expected >= 400 && !strings.Contains(w.Body.String(), `"error":`) {
		t.Fatalf("%s %s returned %d %s", method, path, w.Code, w.Body)
	}
	return w.Body.String()
}

func TestManualHandoff(t *testing.T) {
	for _, key := range []string{"STUDIO_BLUESKY_APP_PASSWORD", "STUDIO_MASTODON_TOKEN", "STUDIO_LINKEDIN_TOKEN", "STUDIO_FACEBOOK_PAGE_TOKEN"} {
		t.Setenv(key, "")
	}
	db := database(t, ":memory:")
	mux := http.NewServeMux()
	stop, err := Mount(mux, db, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	if got := api(t, mux, "GET", "/api/channels", nil, 200); strings.Contains(got, `"connected":true`) {
		t.Fatal(got)
	}
	const path = "/api/deliveries"
	if got := api(t, mux, "GET", path, nil, 200); strings.TrimSpace(got) != "[]" {
		t.Fatal(got)
	}
	img := photo(t, "jpeg")
	body := map[string]any{"id": "first_1", "channel": "linkedin", "project": "Demo", "image": img, "caption": "Texte prêt", "alt": "Portrait"}
	for key, value := range map[string]any{"id": "bad id", "channel": "no-such-service", "scheduledAt": "next Friday", "image": "data:image/jpeg;base64,123", "auto": true} {
		prev, ok := body[key]
		body[key] = value
		api(t, mux, "POST", path, body, 400)
		if ok {
			body[key] = prev
		} else {
			delete(body, key)
		}
	}
	api(t, mux, "POST", path, body, 200)
	api(t, mux, "POST", path, body, 409)
	if got := api(t, mux, "GET", path, nil, 200); !strings.Contains(got, `"status":"manual"`) || !strings.Contains(got, "Texte prêt") || strings.Contains(got, img) {
		t.Fatal(got)
	}
	if got := api(t, mux, "GET", path+"/first_1/media", nil, 200); !strings.Contains(got, img) {
		t.Fatal(got)
	}
	api(t, mux, "GET", path+"/missing/media", nil, 404)
	api(t, mux, "DELETE", path+"/first_1", nil, 200)
	api(t, mux, "DELETE", path+"/first_1", nil, 409)
}

type fake struct {
	account string
	sends   atomic.Int32
}

func (p *fake) Account() string { return p.account }
func (p *fake) Publish(ctx context.Context, s core.Snapshot, kind string, data []byte) core.Outcome {
	p.sends.Add(1)
	return core.Outcome{Status: core.Published, Receipt: "abc"}
}

func TestRestartAndCancellation(t *testing.T) {
	ctx := t.Context()
	when := time.Date(2026, 12, 26, 14, 15, 0, 0, time.FixedZone("UTC+1", 3600))
	path := filepath.Join(t.TempDir(), "studio.db")
	db := database(t, path)
	p := &fake{account: "@brand@host"}
	now := when.Add(-time.Hour)
	q := core.Queue{Grants: fixtureGrant, Store: publishingdb.New(db), Providers: map[string]core.Publisher{"mastodon": p}, Now: func() time.Time { return now }}
	v := core.Snapshot{ID: "one", Channel: "mastodon", Project: "Greeting", Auto: true, ScheduledAt: when, Image: photo(t, "png")}
	if _, err := q.Schedule(ctx, v); !errors.Is(err, core.ErrConsent) {
		t.Fatal(err)
	}
	v.Account = p.account
	for _, id := range []string{"scheduled", "cancel", "manual", "replacement_account", "late", "interrupted"} {
		v.ID = id
		v.Caption = id // distinct revisions, deliberately scheduled for the same instant
		v.Auto = id != "manual"
		if id == "late" {
			v.ScheduledAt = now
		} else {
			v.ScheduledAt = when
		}
		item, err := q.Schedule(ctx, v)
		if err != nil || item.Status != core.Queued || item.ScheduledAt.Location() != time.UTC {
			t.Fatalf("%v %v", item, err)
		}
	}
	if err := q.Store.Cancel(ctx, "cancel"); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	q.Store = publishingdb.New(database(t, path))
	now = when
	if err := q.Store.Advance(ctx, now); err != nil {
		t.Fatal(err)
	}
	// First claim a row as if the host crashed while sending.
	claim, err := q.Store.Claim(ctx, "mastodon", now)
	if err != nil || claim.ID != "interrupted" {
		t.Fatal(claim.ID, err)
	}
	if !errors.Is(q.Store.Cancel(ctx, claim.ID), core.ErrConflict) {
		t.Error("cancelled in-flight delivery")
	}
	p.account = "@other@host"
	if err := q.Dispatch(ctx, "mastodon"); err != nil {
		t.Fatal(err)
	}
	p.account = v.Account
	var wg sync.WaitGroup
	for range 4 {
		wg.Go(func() {
			if err := q.Dispatch(ctx, "mastodon"); err != nil {
				t.Error(err)
			}
		})
	}
	wg.Wait()
	if p.sends.Load() != 1 {
		t.Fatal("duplicate or missing delivery")
	}
	now = when.Add(3 * time.Minute)
	if err = q.Store.Advance(ctx, now); err != nil {
		t.Fatal(err)
	}
	got, err := q.Store.List(ctx)
	if err != nil || len(got) != 6 {
		t.Fatal(got, err)
	}
	expected := map[string]string{"interrupted": "unknown", "replacement_account": "failed", "scheduled": "published", "cancel": "cancelled", "late": "failed", "manual": "manual"}
	for _, v := range got {
		if expected[v.ID] != v.Status {
			t.Errorf("unexpected %v", v)
		}
	}
}

func TestProviders(t *testing.T) {
	for _, tc := range []struct {
		channel string
		code    int
		want    string
	}{
		{"mastodon", 200, "published"}, {"bluesky", 200, "published"},
		{"mastodon", 429, "failed"}, {"bluesky", 503, "unknown"},
	} {
		t.Run(tc.channel+"-"+tc.want, func(t *testing.T) {
			const secret = "mock-private"
			img := photo(t, "png")
			raw, _ := base64.StdEncoding.DecodeString(strings.Split(img, ",")[1])
			var posts atomic.Int32
			remote := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				write := func(s string) { _, _ = io.WriteString(w, s) }
				auth := func(token string) {
					if r.Header.Get("Authorization") != "Bearer "+token {
						t.Error("authorization missing")
					}
				}
				publish := func(response string) {
					posts.Add(1)
					w.WriteHeader(tc.code)
					if tc.code != 200 {
						write(secret)
						return
					}
					write(response)
				}
				switch r.URL.Path {
				case "/api/v1/accounts/verify_credentials":
					auth(secret)
					write(`{"id":"52","username":"studio"}`)
				case "/api/v2/media":
					auth(secret)
					f, h, err := r.FormFile("file")
					if err != nil {
						t.Error(err)
						return
					}
					defer f.Close()
					b, _ := io.ReadAll(f)
					if !bytes.Equal(raw, b) || h.Header.Get("Content-Type") != "image/png" || r.FormValue("description") != "Sunset" {
						t.Error("wrong Mastodon image")
					}
					w.WriteHeader(202)
					write(`{"id":"17","url":null}`)
				case "/api/v1/media/17":
					auth(secret)
					write(`{"id":"17","url":"https://example.org/image"}`)
				case "/api/v1/statuses":
					auth(secret)
					if r.FormValue("status") != "Bonjour" || r.FormValue("media_ids[]") != "17" || r.FormValue("visibility") != "public" || r.Header.Get("Idempotency-Key") != "single" {
						t.Error("wrong status fields")
					}
					publish(`{"id":"23"}`)
				case "/xrpc/com.atproto.server.createSession":
					var credentials struct{ Identifier, Password string }
					if json.NewDecoder(r.Body).Decode(&credentials) != nil || credentials.Identifier != "studio.test" || credentials.Password != secret {
						t.Error("wrong session")
					}
					write(`{"did":"did:plc:xyz","handle":"studio.test","accessJwt":"test-jwt"}`)
				case "/xrpc/com.atproto.repo.uploadBlob":
					auth("test-jwt")
					b, _ := io.ReadAll(r.Body)
					if r.Header.Get("Content-Type") != "image/png" || !bytes.Equal(raw, b) {
						t.Error("wrong Bluesky image")
					}
					write(`{"blob":{"$type":"blob","ref":{"$link":"baf123"},"mimeType":"image/png","size":82}}`)
				case "/xrpc/com.atproto.repo.createRecord":
					auth("test-jwt")
					var req struct {
						Repo, Collection string
						Record           struct {
							Text  string
							Embed struct {
								Images []struct {
									Alt   string
									Image map[string]any
								}
							}
						}
					}
					if json.NewDecoder(r.Body).Decode(&req) != nil || req.Repo != "did:plc:xyz" || req.Record.Text != "Bonjour" || req.Collection != "app.bsky.feed.post" || len(req.Record.Embed.Images) != 1 || req.Record.Embed.Images[0].Alt != "Sunset" || req.Record.Embed.Images[0].Image["ref"] == nil {
						t.Error("wrong record body")
					}
					publish(`{"uri":"at://did:plc:xyz/app.bsky.feed.post/7"}`)
				default:
					t.Errorf("unexpected %s", r.URL.Path)
					w.WriteHeader(404)
				}
			}))
			defer remote.Close()
			var p core.Publisher
			if tc.channel == "mastodon" {
				p = mastodon{endpoint{remote.URL, "@studio@" + strings.TrimPrefix(remote.URL, "https://"), secret, remote.Client()}}
			} else {
				p = bluesky{endpoint{remote.URL, "@studio.test", secret, remote.Client()}}
			}
			mux := http.NewServeMux()
			q := core.Queue{Grants: fixtureGrant, Store: publishingdb.New(database(t, ":memory:")), Providers: map[string]core.Publisher{tc.channel: p}, Now: time.Now}
			register(mux, q)
			ch := api(t, mux, "GET", "/api/channels", nil, 200)
			if !strings.Contains(ch, p.Account()) || strings.Contains(ch, secret) {
				t.Error(ch)
			}
			body := map[string]any{"id": "single", "project": "Ready", "caption": "Bonjour", "alt": "Sunset", "image": img, "channel": tc.channel, "auto": true, "account": "@different"}
			api(t, mux, "POST", "/api/deliveries", body, 400)
			body["account"] = p.Account()
			api(t, mux, "POST", "/api/deliveries", body, 200)
			stop := start(q, 10*time.Millisecond)
			defer stop()
			deadline := time.Now().Add(10 * time.Second)
			for {
				got, err := q.Store.List(t.Context())
				if err != nil || len(got) != 1 {
					t.Fatal(got, err)
				}
				if got[0].Status != "sending" && got[0].Status != "queued" {
					item := got[0]
					if item.Status != tc.want || (item.Receipt != "") != (tc.want == "published") || strings.Contains(item.Error, secret) {
						t.Fatal(item)
					}
					break
				}
				if time.Now().After(deadline) {
					t.Fatal("worker did not finish")
				}
				time.Sleep(10 * time.Millisecond)
			}
			if posts.Load() != 1 {
				t.Errorf("expected one post, got %d", posts.Load())
			}
			api(t, mux, "DELETE", "/api/deliveries/single", nil, 409)
		})
	}
}

func TestAccountConfiguration(t *testing.T) {
	t.Setenv("STUDIO_LINKEDIN_TOKEN", "")
	t.Setenv("STUDIO_FACEBOOK_PAGE_TOKEN", "")
	t.Setenv("STUDIO_BLUESKY_HANDLE", "@studio.bsky.social")
	t.Setenv("STUDIO_BLUESKY_APP_PASSWORD", "test")
	t.Setenv("STUDIO_MASTODON_URL", "https://social.example.org/")
	t.Setenv("STUDIO_MASTODON_USER", "studio")
	t.Setenv("STUDIO_MASTODON_TOKEN", "test")
	enabled := configured()
	if len(enabled) != 2 || enabled["mastodon"].Account() != "@studio@social.example.org" || enabled["bluesky"].Account() != "@studio.bsky.social" {
		t.Fatal("valid profiles are missing")
	}
	t.Setenv("STUDIO_BLUESKY_APP_PASSWORD", "")
	for _, origin := range []string{"http://example.org", "https://user@example.org", "https://example.org/a", "https://example.org/?debug=true", ""} {
		t.Setenv("STUDIO_MASTODON_URL", origin)
		if len(configured()) != 0 {
			t.Fatal("incomplete or unsafe configuration enabled")
		}
	}
}

func TestAccountMismatchPreventsUpload(t *testing.T) {
	remote := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/verify_credentials") && !strings.HasSuffix(r.URL.Path, ".createSession") {
			t.Errorf("unexpected upload to %s", r.URL.Path)
		}
		io.WriteString(w, `{"username":"wrong","handle":"wrong.bsky.social","did":"did:plc:test","accessJwt":"test"}`)
	}))
	defer remote.Close()
	for _, p := range []core.Publisher{
		mastodon{endpoint{remote.URL, "@studio@" + strings.TrimPrefix(remote.URL, "https://"), "fake", remote.Client()}},
		bluesky{endpoint{remote.URL, "@studio.bsky.social", "fake", remote.Client()}},
	} {
		got := p.Publish(t.Context(), core.Snapshot{Account: p.Account()}, "image/png", nil)
		if got.Status != core.Failed {
			t.Fatal(got)
		}
	}
}

func TestRevokedAccessBeforeDispatch(t *testing.T) {
	ctx := t.Context()
	enabled := false
	p := &fake{account: "@studio"}
	q := core.Queue{Grants: fixtureGrant, Store: publishingdb.New(database(t, ":memory:")), Providers: map[string]core.Publisher{"mastodon": p}, Now: time.Now, CanAutomate: func(context.Context) bool { return enabled }}
	v := core.Snapshot{ScheduledAt: time.Now().Add(-time.Second), ID: "sample", Channel: "mastodon", Project: "Pilot", Account: p.account, Auto: true, Image: photo(t, "png")}
	mux := http.NewServeMux()
	register(mux, q)
	api(t, mux, "POST", "/api/deliveries", v, 403)
	enabled = true
	if _, err := q.Schedule(ctx, v); err != nil {
		t.Fatal(err)
	}
	enabled = false
	if err := q.Dispatch(ctx, v.Channel); err != nil {
		t.Fatal(err)
	}
	items, err := q.Store.List(ctx)
	if err != nil || len(items) != 1 || items[0].Status != core.Failed || items[0].Error != core.ErrAccess.Error() || p.sends.Load() != 0 {
		t.Fatal("delivery should fail without sending", items, err)
	}
	v.Auto = false
	v.ID = "manual"
	if _, err := q.Schedule(ctx, v); err != nil {
		t.Fatal(err)
	}
}
