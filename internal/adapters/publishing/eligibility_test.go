package publishing

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

// Synthetic grants accompany test-only adapters. Production has no implicit
// grants, even when an account and credentials have been configured.
func fixtureGrant(channel, account string) core.Grant {
	g := core.Grant{Channel: channel, Account: account, Approved: true, ExpiresAt: time.Date(2099, 1, 1, 0, 0, 0, 0, time.UTC), MediaTypes: []string{"image/jpeg", "image/png"}, MaxBytes: core.MaxImage, MaxPixels: 16_000_000}
	switch channel {
	case "mastodon":
		g.Subject, g.Role = "52", "profile"
		g.Permissions = []string{"read:accounts", "write:media", "write:statuses"}
	case "bluesky":
		g.Subject, g.Role = "did:plc:xyz", "profile"
		g.Permissions = []string{"com.atproto.repo.uploadBlob", "com.atproto.repo.createRecord"}
	case "linkedin":
		g.Subject = account
		g.Role = "member"
		g.Permissions = []string{"w_member_social"}
		if strings.HasPrefix(account, "urn:li:organization:") {
			g.Role = "administrator"
			g.Permissions = []string{"w_organization_social", "image-owner"}
		}
	case "facebook":
		g.Subject, g.Role = strings.TrimPrefix(account, "Page "), "CREATE_CONTENT"
		g.Permissions = []string{"pages_manage_posts", "pages_read_engagement", "pages_show_list"}
	}
	return g
}

func TestDispatchEligibility(t *testing.T) {
	now := time.Date(2026, 12, 26, 10, 0, 0, 0, time.UTC)
	ctx := t.Context()
	for _, route := range []struct{ channel, account string }{
		{"mastodon", "@studio@host.test"}, {"bluesky", "@studio.test"}, {"facebook", "Page 420"},
		{"linkedin", "urn:li:person:abc"}, {"linkedin", "urn:li:organization:42"},
	} {
		t.Run(route.channel+"/"+route.account, func(t *testing.T) {
			p := &fake{account: route.account}
			g := fixtureGrant(route.channel, route.account)
			q := core.Queue{Store: publishingdb.New(database(t, ":memory:")), Now: func() time.Time { return now },
				Providers: map[string]core.Publisher{route.channel: p}, Grants: func(string, string) core.Grant { return g }}
			v := core.Snapshot{Channel: route.channel, Account: route.account, Image: photo(t, "png"), Project: "Proof", Auto: true}
			check := func(name string, change func(*core.Grant), want error) {
				t.Helper()
				g = fixtureGrant(route.channel, route.account)
				v.ID, v.Caption = name, name
				if _, err := q.Schedule(ctx, v); err != nil {
					t.Fatal(name, err)
				}
				change(&g)
				if err := q.Dispatch(ctx, route.channel); err != nil {
					t.Fatal(name, err)
				}
				row := delivery(t, q, name)
				if row.Status != core.Failed || !row.ManualFallback || row.Error != want.Error() || p.sends.Load() != 0 {
					t.Fatalf("incorrect hold for %s: %+v", name, row)
				}
				if _, err := q.Schedule(ctx, v); !errors.Is(err, want) {
					t.Fatalf("admission mismatch for %s: %v", name, err)
				}
			}
			check("expiry", func(g *core.Grant) { g.ExpiresAt = now }, core.ErrGrant)
			check("revoked", func(g *core.Grant) { g.Approved = false }, core.ErrGrant)
			check("account", func(g *core.Grant) { g.Account = "another" }, core.ErrGrant)
			check("channel", func(g *core.Grant) { g.Channel = "another" }, core.ErrGrant)
			check("role", func(g *core.Grant) { g.Role = "viewer" }, core.ErrGrant)
			check("bytes", func(g *core.Grant) { g.MaxBytes = 1 }, core.ErrMedia)
			check("pixels", func(g *core.Grant) { g.MaxPixels = 3 }, core.ErrMedia)
			check("mime", func(g *core.Grant) { g.MediaTypes = []string{"image/jpeg"} }, core.ErrMedia)
			for i := range g.Permissions {
				check("scope"+string(rune('a'+i)), func(g *core.Grant) { g.Permissions[i] = "read-only" }, core.ErrGrant)
			}
			if p.sends.Load() != 0 {
				t.Fatal("contacted an ineligible provider")
			}
		})
	}
}

func TestHostEvidenceAndManualFallback(t *testing.T) {
	now := time.Date(2026, 12, 26, 10, 0, 0, 0, time.UTC)
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "grants.json")
	t.Setenv("STUDIO_PUBLISH_GRANTS_FILE", path)
	p := &fake{account: "@studio@host.test"}
	q := core.Queue{Store: publishingdb.New(database(t, ":memory:")), Now: func() time.Time { return now },
		Providers: map[string]core.Publisher{"mastodon": p}, Grants: hostGrant}
	v := core.Snapshot{ID: "blocked", Channel: "mastodon", Account: p.account, Caption: "Lomé", Alt: "Image", Image: photo(t, "png"), Project: "Proof", Auto: true}
	g := fixtureGrant(v.Channel, v.Account)
	raw, err := json.Marshal(g)
	if err != nil {
		t.Fatal(err)
	}
	write := func(value string) {
		t.Helper()
		if err := os.WriteFile(path, []byte(value), 0600); err != nil {
			t.Fatal(err)
		}
	}
	for _, bad := range []string{"", "[{}]", string(raw), "[" + string(raw) + "," + string(raw) + "]", "[" + string(raw) + "] []", strings.Repeat(" ", 65536) + "[" + string(raw) + "]"} {
		write(bad)
		if q.Channels()[0].Connected {
			t.Fatal("invalid grant enabled automatic posting")
		}
		if _, err := q.Schedule(ctx, v); !errors.Is(err, core.ErrGrant) {
			t.Fatal(err)
		}
	}
	write("[" + string(raw) + "]")
	if !q.Channels()[0].Connected {
		t.Fatal("missing grant")
	}
	if _, err := q.Schedule(ctx, v); err != nil {
		t.Fatal(err)
	}
	// An unchanged handle can refer to a new immutable publisher.
	write(strings.Replace("["+string(raw)+"]", `"subject":"52"`, `"subject":"53"`, 1))
	if err := q.Dispatch(ctx, v.Channel); err != nil {
		t.Fatal(err)
	}
	item := delivery(t, q, v.ID)
	if !item.ManualFallback || item.Status != core.Failed || p.sends.Load() != 0 {
		t.Fatal(item)
	}
	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	if q.Channels()[0].Connected {
		t.Fatal("revocation ignored")
	}
	q.Allowance = func(context.Context, string, bool, bool) int { return 0 }
	if _, err := q.Handoff(ctx, v.ID, "manual"); !errors.Is(err, core.ErrAccess) {
		t.Fatal(err)
	}
	q.Allowance = nil
	mux := http.NewServeMux()
	register(mux, q)
	route := "/api/deliveries/blocked/handoff"
	api(t, mux, "POST", route, map[string]any{"id": "manual", "auto": true}, 400)
	api(t, mux, "POST", route, map[string]any{"id": "manual", "caption": "changed"}, 400)
	api(t, mux, "POST", route, map[string]any{"id": "manual"}, 200)
	api(t, mux, "POST", route, map[string]any{"id": "duplicate"}, 409)
	manual := delivery(t, q, "manual")
	image, err := q.Store.Media(ctx, manual.ID)
	if err != nil || manual.Status != core.Manual || manual.Auto || manual.Account != "" || manual.Caption != v.Caption || manual.Alt != v.Alt || image != v.Image || delivery(t, q, v.ID).ManualFallback || p.sends.Load() != 0 {
		t.Fatal(manual, err)
	}
}

func TestEligibilityRecheckAfterUpload(t *testing.T) {
	ctx := t.Context()
	active := true
	uploads := 0
	client := &http.Client{Transport: linkedInTransport(func(r *http.Request) (*http.Response, error) {
		switch r.URL.Path {
		case "/api/v1/accounts/verify_credentials":
			return fixtureResponse(200, `{"id":"52","username":"studio"}`, ""), nil
		case "/api/v2/media":
			uploads++
			active = false
			return fixtureResponse(200, `{"id":"7","url":"https://local.test/7"}`, ""), nil
		default:
			t.Fatalf("unexpected final write %s", r.URL.Path)
			return nil, nil
		}
	})}
	p := mastodon{endpoint{"https://local.test", "@studio@local.test", "dummy", client}}
	q := core.Queue{Store: publishingdb.New(database(t, ":memory:")), Now: time.Now, Providers: map[string]core.Publisher{"mastodon": p},
		Grants: func(channel, account string) core.Grant {
			g := fixtureGrant(channel, account)
			g.Approved = active
			return g
		}}
	v := core.Snapshot{ID: "inflight", Channel: "mastodon", Account: p.Account(), Image: photo(t, "jpeg"), Project: "Proof", Auto: true}
	if _, err := q.Schedule(ctx, v); err != nil {
		t.Fatal(err)
	}
	if err := q.Dispatch(ctx, v.Channel); err != nil {
		t.Fatal(err)
	}
	if item := delivery(t, q, v.ID); item.Status != core.Failed || !item.ManualFallback || uploads != 1 {
		t.Fatal(item)
	}
}

func TestUnsupportedRoutesAndUnsafeRetries(t *testing.T) {
	ctx := t.Context()
	p := &fake{account: "@studio@host.test"}
	db := database(t, ":memory:")
	q := core.Queue{Store: publishingdb.New(db), Now: time.Now, Providers: map[string]core.Publisher{"mastodon": p}, Grants: fixtureGrant}
	v := core.Snapshot{ID: "old", Channel: "mastodon", Account: p.Account(), Image: photo(t, "png"), Project: "Proof", Auto: true}
	for _, ch := range []string{"instagram", "tiktok", "youtube", "pinterest", "x", "threads", "whatsapp"} {
		q.Providers[ch] = p
		v.ID, v.Channel, v.Auto = ch, ch, true
		if _, err := q.Schedule(ctx, v); !errors.Is(err, core.ErrGrant) {
			t.Fatal(ch, err)
		}
		v.Auto = false
		if item, err := q.Schedule(ctx, v); err != nil || item.Status != core.Manual || item.Account != "" {
			t.Fatal(ch, err)
		}
	}
	for id, stmt := range map[string]string{
		"consent":  "UPDATE deliveries SET consent_at=consent_at+3600000 WHERE id=?",
		"revision": "UPDATE deliveries SET caption='changed' WHERE id=?",
		"attempt":  "INSERT INTO delivery_attempts(id,started,author,media) VALUES(?,0,'studio','mock')",
	} {
		v.ID, v.Caption, v.Channel, v.Auto = id, id, "mastodon", true
		if _, err := q.Schedule(ctx, v); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(stmt, id); err != nil {
			t.Fatal(err)
		}
		if err := q.Dispatch(ctx, v.Channel); err != nil {
			t.Fatal(err)
		}
		row := delivery(t, q, id)
		if row.ManualFallback || p.sends.Load() != 0 || (id == "attempt" && row.Status != core.Unknown) || (id != "attempt" && row.Status != core.Failed) {
			t.Fatal(row)
		}
		if _, err := q.Handoff(ctx, id, "copy"); !errors.Is(err, core.ErrConflict) {
			t.Fatal(id, err)
		}
	}
}

func TestSubjectMustMatchBeforeMediaDisclosure(t *testing.T) {
	for _, route := range []struct{ channel, account, path, response string }{
		{"mastodon", "@studio@local.test", "/api/v1/accounts/verify_credentials", `{"id":"900","username":"studio"}`},
		{"bluesky", "@studio.test", "/xrpc/com.atproto.server.createSession", `{"did":"did:plc:changed","handle":"studio.test","accessJwt":"dummy"}`},
	} {
		t.Run(route.channel, func(t *testing.T) {
			calls := 0
			client := &http.Client{Transport: linkedInTransport(func(r *http.Request) (*http.Response, error) {
				calls++
				if r.URL.Path != route.path {
					t.Fatalf("unexpected request after subject mismatch %s", r.URL.Path)
				}
				return fixtureResponse(200, route.response, ""), nil
			})}
			e := endpoint{"https://local.test", route.account, "dummy", client}
			var adapter core.Publisher = mastodon{e}
			if route.channel == "bluesky" {
				adapter = bluesky{e}
			}
			q := core.Queue{Store: publishingdb.New(database(t, ":memory:")), Now: time.Now, Providers: map[string]core.Publisher{route.channel: adapter}, Grants: fixtureGrant}
			v := core.Snapshot{ID: "changed", Channel: route.channel, Account: route.account, Image: photo(t, "png"), Project: "Proof", Auto: true}
			if _, err := q.Schedule(t.Context(), v); err != nil {
				t.Fatal(err)
			}
			if err := q.Dispatch(t.Context(), route.channel); err != nil {
				t.Fatal(err)
			}
			if row := delivery(t, q, v.ID); row.Status != core.Failed || calls != 1 {
				t.Fatal(row)
			}
		})
	}
}
