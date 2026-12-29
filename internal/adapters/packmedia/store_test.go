package packmedia

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/database/sqlite"
)

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

// Only original Studio artwork and a temporary local signing identity are used.
func fixture(t *testing.T) (manifest, string, func(manifest) string) {
	t.Helper()
	m := paperRelease().manifest
	m.ID = "tour"
	m.Rule = "pack.Product pulse"
	m.Items = m.Items[:2]
	m.Items[1].Requires = []string{m.Items[0].ID}
	root := t.TempDir()
	dir := filepath.Join(root, m.ID)
	must(t, os.Mkdir(dir, 0700))
	pub, key, err := ed25519.GenerateKey(rand.Reader)
	must(t, err)
	t.Setenv("STUDIO_PACK_DIRECTORY", root)
	t.Setenv("STUDIO_PACK_VERIFY_KEY", base64.StdEncoding.EncodeToString(pub))
	for i, a := range m.Items {
		must(t, os.WriteFile(filepath.Join(dir, a.Preview), paperJPEG(i, true), 0600))
		must(t, os.WriteFile(filepath.Join(dir, a.Digest), paperJPEG(i, false), 0600))
	}
	return m, dir, func(m manifest) string {
		raw, err := json.Marshal(m)
		must(t, err)
		must(t, os.WriteFile(filepath.Join(dir, "manifest.json"), raw, 0600))
		must(t, os.WriteFile(filepath.Join(dir, "manifest.sig"), ed25519.Sign(key, raw), 0600))
		return hash(raw)
	}
}

func profile(t *testing.T, rules plans.Rules) func() *store {
	t.Helper()
	dir := t.TempDir()
	repo, err := sqlite.Open(filepath.Join(dir, "studio.db"))
	must(t, err)
	t.Cleanup(func() { repo.DB.Close() })
	return func() *store {
		s, err := newStore(repo.DB, dir, func(context.Context) plans.Rules { return rules })
		must(t, err)
		must(t, s.initialize())
		return s
	}
}

func ask(t *testing.T, s *store, path string, a *action, status int) []byte {
	t.Helper()
	method := "GET"
	if a != nil {
		method = "POST"
	}
	body, err := json.Marshal(a)
	must(t, err)
	r := httptest.NewRequest(method, "/api/pack-media"+path, bytes.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	if w.Code != status {
		t.Fatalf("%s expected %d got %d %.120s", path, status, w.Code, w.Body.String())
	}
	return w.Body.Bytes()
}

func TestDownloadLifecycle(t *testing.T) {
	m, dir, sign := fixture(t)
	rev := sign(m)
	a, b := m.Items[0], m.Items[1]
	req := action{Revision: rev, Items: []string{b.ID}, Project: "doc"}
	rules := plans.Rules{}
	restart := profile(t, rules)
	s := restart()
	if len(s.packs) != 2 {
		t.Fatal("catalogue missing")
	}
	ask(t, s, "/preview?revision="+rev+"&item="+a.ID, nil, 200)
	ask(t, s, "/step", &req, 403)
	rules[m.Rule] = 1
	s.free = func(string) int64 { return a.Bytes + b.Bytes - 1 }
	ask(t, s, "/step", &req, 507)
	s.free = available
	ask(t, s, "/step", &req, 200)
	s = restart()
	p := s.packs[rev]
	states, err := s.status(p)
	must(t, err)
	if states[a.ID].Received != min(int64(partSize), a.Bytes) || states[a.ID].Installed {
		t.Fatal("resume point lost or partial selection activated")
	}
	if !states[a.ID].Pending || !states[b.ID].Pending || states[b.ID].Received != 0 {
		t.Fatal("selection lost before second file started")
	}
	both := action{Revision: rev, Items: []string{a.ID, b.ID}}
	ask(t, s, "/remove", &both, 200)
	states, err = s.status(p)
	must(t, err)
	if states[a.ID].Pending || states[b.ID].Pending {
		t.Fatal("removal retained paused selection")
	}
	// Corruption cannot make the adjacent valid original usable.
	must(t, os.WriteFile(filepath.Join(dir, b.Digest), make([]byte, b.Bytes), 0600))
	total := (a.Bytes+partSize-1)/partSize + (b.Bytes+partSize-1)/partSize
	for i := int64(1); i < total; i++ {
		ask(t, s, "/step", &req, 200)
	}
	ask(t, s, "/step", &req, 422)
	one := action{Revision: rev, Items: []string{a.ID}, Project: "doc"}
	ask(t, s, "/use", &one, 409)
	must(t, os.WriteFile(filepath.Join(dir, b.Digest), paperJPEG(1, false), 0600))
	for i := int64(0); i < b.Bytes; i += partSize {
		ask(t, s, "/step", &req, 200)
	}
	states, err = s.status(p)
	must(t, err)
	if states[a.ID].Pending || states[b.ID].Pending {
		t.Fatal("installed files marked as pending")
	}
	ask(t, s, "/remove", &one, 409)
	rules[m.Rule] = 0
	ask(t, s, "/use", &req, 403)
	rules[m.Rule] = 1
	other := profile(t, rules)()
	ask(t, other, "/use", &req, 409)
	ask(t, s, "/use", &req, 200)
	_, err = s.db.Exec("INSERT INTO projects VALUES ('doc','Draft',1,0,'{}')")
	must(t, err)
	ask(t, s, "/remove", &both, 409)
	m.Version++
	next := sign(m)
	s = restart()
	if s.packs[rev] == nil || s.packs[rev].read != nil || s.packs[next] == nil {
		t.Fatal("update lost prior release or is reusing it")
	}
	ask(t, s, "/step", &req, 403)
	ask(t, s, "/remove", &both, 409)
	_, err = s.db.Exec("DELETE FROM projects WHERE id='doc'")
	must(t, err)
	got := ask(t, s, "/remove", &both, 200)
	var response struct{ Freed int64 }
	must(t, json.Unmarshal(got, &response))
	if response.Freed != a.Bytes+b.Bytes {
		t.Fatalf("wrong reclaimed space %s", got)
	}
}

func TestCatalogueRejectsInvalidReleases(t *testing.T) {
	m, dir, sign := fixture(t)
	reject := func() {
		t.Helper()
		if p, bad := optionalReleases(); !bad || len(p) > 0 {
			t.Fatal("invalid release visible")
		}
	}
	m.PreviewCleared = false
	sign(m)
	reject()
	m.PreviewCleared = true
	m.Items[0].Requires = []string{m.Items[1].ID}
	sign(m)
	reject()
	m.Items[0].Requires = nil
	sign(m)
	must(t, os.WriteFile(filepath.Join(dir, "manifest.sig"), []byte("truncated"), 0600))
	reject()
	sign(m)
	must(t, os.WriteFile(filepath.Join(dir, m.Items[1].Preview), []byte("stale preview"), 0600))
	reject()
}

func TestPurchasedPackRequiresExactRelease(t *testing.T) {
	m, _, sign := fixture(t)
	m.PurchaseOnly = true
	rev := sign(m)
	rules := plans.Default().Matrix[plans.Ultimate]
	s := profile(t, rules)()
	request := action{Revision: rev, Items: []string{m.Items[0].ID}}
	ask(t, s, "/step", &request, 403)
	edition := plans.PackRelease{ID: m.ID, Version: m.Version, Revision: rev}
	for _, mismatch := range []plans.PackRelease{
		{ID: "other", Version: m.Version, Revision: rev},
		{ID: m.ID, Version: m.Version + 1, Revision: rev},
		{ID: m.ID, Version: m.Version, Revision: hash([]byte("replaced"))},
	} {
		rules[mismatch.GrantKey(m.Rule)] = 1
	}
	rules[edition.GrantKey("pack.The ritual")] = 1
	ask(t, s, "/step", &request, 403)
	rules[edition.GrantKey(m.Rule)] = 1
	ask(t, s, "/step", &request, 200)
	delete(rules, edition.GrantKey(m.Rule))
	ask(t, s, "/step", &request, 403)
}

// A saved design pins its sources. The user cannot remove the collection
// just to repair one damaged original.
func TestPinnedOriginalRepair(t *testing.T) {
	m, _, sign := fixture(t)
	rev := sign(m)
	rules := plans.Rules{m.Rule: 1}
	restart := profile(t, rules)
	s := restart()
	a := m.Items[0]
	req := action{Revision: rev, Items: []string{a.ID}, Project: "post"}
	for offset := int64(0); offset < a.Bytes; offset += partSize {
		ask(t, s, "/step", &req, 200)
	}
	ask(t, s, "/use", &req, 200)
	_, err := s.db.Exec("INSERT INTO projects VALUES ('post','Pinned post',1,0,'{}')")
	must(t, err)
	path := s.path(s.packs[rev], a)
	must(t, os.Truncate(path, a.Bytes+1))
	ask(t, s, "/remove", &req, 409)
	ask(t, s, "/step", &req, 422)
	// Retry explicitly. The last byte arrives just as the account reports
	// withdrawal, so the previous installation marker must not take effect.
	for offset := int64(0); offset < a.Bytes-partSize; offset += partSize {
		ask(t, s, "/step", &req, 200)
	}
	checks := 0
	s.decisions = func(context.Context) plans.Rules {
		checks++
		if checks > 1 {
			return nil
		}
		return rules
	}
	ask(t, s, "/step", &req, 403)
	s = restart()
	states, err := s.status(s.packs[rev])
	must(t, err)
	if item := states[a.ID]; item.Installed || !item.Pending || item.Pinned != "Pinned post" || item.Received != a.Bytes {
		t.Fatal("uncommitted repair marked installed or pin lost")
	}
	ask(t, s, "/use", &req, 409)
	var result struct {
		Written int64
		Done    bool
	}
	must(t, json.Unmarshal(ask(t, s, "/step", &req, 200), &result))
	if !result.Done || result.Written != 0 {
		t.Fatal("repair should verify staged bytes without a second transfer")
	}
	ask(t, s, "/use", &req, 200)
	ask(t, s, "/remove", &req, 409)
}
