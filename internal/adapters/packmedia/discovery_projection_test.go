package packmedia

import (
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/domain/plans"
)

func TestDiscoveryProjectionIsCurrentMetadataOnly(t *testing.T) {
	m, dir, sign := fixture(t)
	old := sign(m)
	restart := profile(t, plans.Rules{m.Rule: 1})
	first := restart()
	ask(t, first, "/step", &action{Revision: old, Items: []string{m.Items[0].ID}}, 200)
	m.Version++
	revision := sign(m)
	s := restart()
	// The prior installed release has a storage record, but no current
	// catalogue authority. Discovery deliberately does not enumerate it.
	before, err := os.ReadDir(s.dir)
	must(t, err)
	payload := ask(t, s, "/discovery", nil, 200)
	after, err := os.ReadDir(s.dir)
	must(t, err)
	if len(before) != len(after) {
		t.Fatal("metadata discovery materialized assets")
	}
	var d struct {
		Packs []struct {
			ID, Revision, Origin, Rights string
			Items                        []struct{ ID, Digest, Mime string }
		}
	}
	must(t, json.Unmarshal(payload, &d))
	if len(d.Packs) != 2 {
		t.Fatalf("expected bundled/current signed releases, got %s", payload)
	}
	for _, p := range d.Packs {
		if p.Revision == old || p.Rights == "" {
			t.Fatal("archived or unlicensed descriptor")
		}
		if p.ID == "studio-paper" && p.Origin != "bundled" {
			t.Fatal("bundled source misrepresented")
		}
		if p.ID == m.ID && (p.Revision != revision || p.Origin != "signed" || p.Items[0].Digest != m.Items[0].Digest) {
			t.Fatal("signed identity changed")
		}
	}
	for _, private := range []string{`"pinned"`, `"received"`, `"installed"`, `"preview"`, `"canUse"`, `"project"`} {
		if strings.Contains(string(payload), private) {
			t.Fatalf("discovery includes unnecessary storage or private metadata: %s", private)
		}
	}
	// Invalid current release has no descriptor, never falls back to archive.
	must(t, os.WriteFile(dir+"/manifest.sig", []byte("invalid"), 0600))
	var invalid struct {
		Packs   []json.RawMessage
		Invalid bool
	}
	must(t, json.Unmarshal(ask(t, restart(), "/discovery", nil, 200), &invalid))
	if !invalid.Invalid || len(invalid.Packs) != 1 {
		t.Fatal("invalid signed release exposed")
	}
}
