package accounts

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/domain/project"
)

func TestPlanAdministration(t *testing.T) {
	f := setup(t)
	owner := f.login("alice@example.org", "desktop")
	other := f.login("other@example.org", "phone")
	call := func(token, body string, want int) string {
		t.Helper()
		method := "POST"
		if body == "" {
			method = "GET"
		}
		r := httptest.NewRequest(method, "/v1/policy", strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		if token != "" {
			r.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("got %d, want %d: %.200s", w.Code, want, w.Body.String())
		}
		return w.Body.String()
	}
	call("", "", 401)
	call(owner.Token, "", 403)
	f.s.owner = owner.AccountID
	path := t.TempDir() + "/drafts.json"
	for _, bad := range []string{`{}`, `{"free":{"product":12,"plan":23}}`, `{"mini":{"product":12,"plan":23,"price":5}}`, `{"mini":{"product":12,"plan":23},"max":{"product":12,"plan":23}}`, `{"mini":{"product":12,"plan":23,"plan":33}}`, `{"max":{"product":12,"plan":0}}`, `{"mini":{"product":9007199254740992,"plan":23}}`, `{"mini":{"product":12,"plan":23}}{}`} {
		if err := os.WriteFile(path, []byte(bad), 0600); err != nil {
			t.Fatal(err)
		}
		if WithOfferDrafts(f.s, path, true) == nil {
			t.Fatal("invalid drafts accepted")
		}
	}
	path = "../../../docs/freemius-drafts.json"
	if WithOfferDrafts(f.s, path, false) == nil {
		t.Fatal("drafts in production")
	}
	if err := WithOfferDrafts(f.s, path, true); err != nil {
		t.Fatal(err)
	}
	var data struct {
		DraftIDs map[string]plans.DraftIDs `json:"draftIDs"`
		Current  plans.Policy              `json:"current"`
	}
	if err := json.Unmarshal([]byte(call(owner.Token, "", 200)), &data); err != nil {
		t.Fatal(err)
	}
	if len(data.DraftIDs) != 3 || len(data.Current.Offers) != 0 || f.s.annual != nil {
		t.Fatal("drafts leaked into offers")
	}
	for key, id := range map[string]int64{"mini": 90758, "max": 90760, "ultimate": 90761} {
		if data.DraftIDs[key] != (plans.DraftIDs{Product: 51113, Plan: id}) {
			t.Fatal("wrong dashboard IDs")
		}
	}
	call(other.Token, "", 403)
	call(other.Token, `{"planOwner":true}`, 403)
	call(owner.Token, `{"base":1,"base":1,"restore":1}`, 400)
	call(owner.Token, `{"base":1,"restore":1,"url":"untrusted"}`, 400)
	p := plans.Default()
	p.Matrix[plans.Free]["control.size"] = 0
	p.Matrix[plans.Free]["network.linkedin"] = 0
	p.Offers["mini"] = plans.Offer{Product: 42, Plan: 12, Price: 14, AnnualMinor: 400, Currency: "USD"}
	e := edit{Base: 1, Draft: &p, Preview: true}
	send := func(code int) string { t.Helper(); b, _ := json.Marshal(e); return call(owner.Token, string(b), code) }
	if !strings.Contains(send(200), "network.linkedin") {
		t.Fatal("incomplete preview")
	}
	if f.call("me", other.Token, "", 200).Version != 1 {
		t.Fatal("preview published")
	}
	e.Preview = false
	send(422)
	e.ApplyToExisting = true
	send(200)
	send(409)
	st := f.call("me", other.Token, "", 200)
	r := st.Matrix[plans.Free]
	if st.Owner || st.Version != 2 || r["control.size"] != 0 || r.Allow("linkedin", false, false) || !r.Allow("mastodon", false, false) {
		t.Fatal("incorrect subscriber policy")
	}
	if !f.call("me", owner.Token, "", 200).Owner {
		t.Fatal("missing owner")
	}
	e = edit{Base: 2, Restore: 1, ApplyToExisting: true}
	send(200)
	saved := call(owner.Token, "", 200)
	if !strings.Contains(saved, owner.AccountID) || !strings.Contains(saved, `"restored":1`) {
		t.Fatal("missing audit trail")
	}
	if _, err := NewWithOwner(f.s.db, nil, f.s.owner); err != nil {
		t.Fatal(err)
	}
	restored, v, err := f.s.snapshot(t.Context(), 0)
	if err != nil || v != 3 || len(restored.Changes(plans.Default())) > 0 {
		t.Fatal("rollback did not survive restart")
	}
}

func TestPolicyValidation(t *testing.T) {
	for name, mutate := range map[string]func(plans.Policy){
		"missing tier":       func(p plans.Policy) { delete(p.Matrix, plans.Max) },
		"blank":              func(p plans.Policy) { delete(p.Matrix[plans.Free], "control.size") },
		"quota":              func(p plans.Policy) { p.Matrix[plans.Free]["pages"] = 0 },
		"unsupported length": func(p plans.Policy) { p.Matrix[plans.Max]["pages"] = 21 },
		"inconsistent":       func(p plans.Policy) { p.Matrix[plans.Max]["pages"] = 10 },
		"invalid switch":     func(p plans.Policy) { p.Matrix[plans.Max]["video.audio"] = 3 },
		"unknown":            func(p plans.Policy) { p.Matrix[plans.Mini]["premium"] = 1 },
		"free sample":        func(p plans.Policy) { p.Matrix[plans.Free]["pack.Studio collection"] = 0 },
		"ambiguous offer": func(p plans.Policy) {
			o := plans.Offer{Product: 1, Plan: 2, Price: 3, AnnualMinor: 4, Currency: "USD"}
			p.Offers["mini"] = o
			p.Offers["pack.Campus life"] = o
		},
	} {
		t.Run(name, func(t *testing.T) {
			p := plans.Default()
			mutate(p)
			if p.Validate() == nil {
				t.Fatal("accepted invalid policy")
			}
		})
	}
}

func TestProjectQuotaAfterDowngrade(t *testing.T) {
	f := setup(t)
	f.s.projectSync = true
	u := f.login("alice@example.org", "test")
	save := func(id string, pages, revision, want int) {
		t.Helper()
		doc := project.Project{ID: id, Schema: 2, Name: "Quota", Locale: "fr", Format: "portrait"}
		for i := range pages {
			doc.Pages = append(doc.Pages, project.Page{ID: fmt.Sprintf("p%d", i), Duration: 5, Zoom: 100, Size: 82, Align: "left", Logo: "none", Accent: "silver"})
		}
		raw, _ := json.Marshal(doc)
		req := httptest.NewRequest("PUT", "/v1/projects/"+id, bytes.NewReader(raw))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("If-Match", strconv.Itoa(revision))
		req.Header.Set("Authorization", "Bearer "+u.Token)
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("got %v, want %v: %s", w.Code, want, w.Body.String())
		}
	}
	save("one", 6, 0, 403)
	f.call("activate", u.Token, `{"key":"test-purchase"}`, 200)
	save("one", 7, 0, 200)
	f.call("deactivate", u.Token, "{}", 200)
	save("one", 7, 1, 200)
	save("one", 8, 2, 403)
	save("one", 6, 2, 200)
	p := plans.Default()
	p.Matrix[plans.Free]["projects"] = 1
	raw, _ := json.Marshal(p)
	if _, err := f.s.db.Exec("INSERT INTO plan_revisions VALUES(2,'fixture','',0,'[]',?)", raw); err != nil {
		t.Fatal(err)
	}
	save("two", 1, 0, 403)
	save("one", 5, 3, 200)
}

func TestLegacyPolicyAcquiresStudioPlates(t *testing.T) {
	f := setup(t)
	p := plans.Default()
	p.Matrix[plans.Mini]["background.6"] = 0
	for _, r := range p.Matrix {
		for n := 19; n <= 24; n++ {
			delete(r, fmt.Sprintf("background.%d", n))
		}
	}
	if p.Validate() == nil {
		t.Fatal("incomplete new draft allowed")
	}
	raw, _ := json.Marshal(p)
	if _, err := f.s.db.Exec("INSERT INTO plan_revisions VALUES(2,'fixture','',0,'[]',?)", raw); err != nil {
		t.Fatal(err)
	}
	migrated, v, err := f.s.snapshot(t.Context(), 2)
	if err != nil || v != 2 || migrated.Matrix[plans.Free]["background.19"] != 1 || migrated.Matrix[plans.Mini]["background.6"] != 0 {
		t.Fatal("legacy migration failed")
	}
}

func TestOlderPolicyRequiresOptInForComponentPacks(t *testing.T) {
	f := setup(t)
	p := plans.Default()
	keys := []string{"pack.Violet Grid", "pack.Coral Noir", "pack.Process Studio"}
	for _, r := range p.Matrix {
		for _, key := range keys {
			delete(r, key)
		}
	}
	if p.Validate() == nil {
		t.Fatal("new drafts require explicit pack decisions")
	}
	raw, _ := json.Marshal(p)
	if _, err := f.s.db.Exec("INSERT INTO plan_revisions VALUES(2,'fixture','',0,'[]',?)", raw); err != nil {
		t.Fatal(err)
	}
	migrated, v, err := f.s.snapshot(t.Context(), 0)
	if err != nil || v != 2 {
		t.Fatal("failed to load old policy", err)
	}
	for tier, r := range migrated.Matrix {
		for _, key := range keys {
			if value, ok := r[key]; !ok || value != 0 {
				t.Fatal("legacy policy inferred a new entitlement", tier, key)
			}
		}
	}
	migrated.Matrix[plans.Mini][keys[0]] = 1
	migrated.Matrix[plans.Mini].ExpandLegacyPacks()
	if migrated.Matrix[plans.Mini][keys[0]] != 1 || migrated.Matrix[plans.Ultimate][keys[0]] != 0 || migrated.Validate() != nil {
		t.Fatal("the owner must retain independent, non-monotonic switches")
	}
}

// Model an explicit owner decision independently of the shipped defaults.
func (f *fixture) setFreeCapability(key string, value int) {
	f.t.Helper()
	p, version, err := f.s.snapshot(f.t.Context(), 0)
	if err != nil {
		f.t.Fatal(err)
	}
	p.Matrix[plans.Free][key] = value
	if err = p.Validate(); err != nil {
		f.t.Fatal(err)
	}
	b, err := json.Marshal(p)
	if err != nil {
		f.t.Fatal(err)
	}
	if _, err = f.s.db.Exec("INSERT INTO plan_revisions VALUES(?,'fixture','',0,'[]',?)", version+1, b); err != nil {
		f.t.Fatal(err)
	}
}

func TestProjectTransferSwitch(t *testing.T) {
	f := setup(t)
	f.s.projectSync = true
	u := f.login(f.owner, "desktop")
	call := func(method, path string, want int) {
		t.Helper()
		req := httptest.NewRequest(method, "/v1/projects"+path, nil)
		req.Header.Set("Authorization", "Bearer "+u.Token)
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("%s %s got %d want %d", method, path, w.Code, want)
		}
	}
	call("GET", "", 200)
	f.setFreeCapability("sync.projects", 0)
	call("GET", "", 403)
	call("GET", "/post", 403)
	call("GET", "/post/versions", 403)
	call("GET", "/post/sources/audio/0", 403)
	call("PUT", "/post/sources/audio/0", 403)
	call("DELETE", "/post", 403)
	f.setFreeCapability("sync.projects", 1)
	call("GET", "", 200)
}

func TestCatalogueUpgradesOnlyUnpublishedDefaults(t *testing.T) {
	f := setup(t)
	legacy := plans.Default()
	for _, r := range legacy.Matrix {
		delete(r, "sync.google")
		delete(r, "wizard")
		delete(r, "art.colour")
	}
	legacy.Matrix[plans.Free]["pack.Violet Grid"] = 0
	legacy.Matrix[plans.Free]["publish.automatic"] = 0
	raw, err := json.Marshal(legacy)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = f.s.db.Exec("UPDATE plan_revisions SET snapshot=? WHERE version=1", string(raw)); err != nil {
		t.Fatal(err)
	}
	first, _, err := f.s.snapshot(t.Context(), 1)
	if err != nil || first.Matrix[plans.Free]["pack.Violet Grid"] != 1 || first.Matrix[plans.Free]["publish.automatic"] != 1 {
		t.Fatal("new installation defaults missing", err)
	}
	if _, err = f.s.db.Exec("INSERT INTO plan_revisions VALUES(2,'owner','',0,'[]',?)", string(raw)); err != nil {
		t.Fatal(err)
	}
	next, _, err := f.s.snapshot(t.Context(), 0)
	if err != nil || next.Matrix[plans.Free]["pack.Violet Grid"] != 0 || next.Matrix[plans.Free]["publish.automatic"] != 0 || !next.Matrix[plans.Mini].Enabled("sync.google") || next.Matrix[plans.Max].Enabled("art.colour") {
		t.Fatal("owner override changed during upgrade", err)
	}
}
