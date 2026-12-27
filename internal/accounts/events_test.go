package accounts

import (
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

const (
	testPlanSecret = "test-only-plan-signing-material"
	testPackSecret = "test-only-pack-signing-material"
	planEvent      = `{"id":"57","type":"subscription.cancelled","plugin_id":"51113",
 "objects":{"subscription":{"plugin_id":"51113","license_id":"101","environment":1},"license":null}}`
	packEvent = `{"id":"57","type":"payment.refund","plugin_id":22,
 "objects":{"payment":{"plugin_id":22,"license_id":"202","environment":1},"license":{"plugin_id":22,"id":202,"environment":1}}}`
)

func eventConfig(t *testing.T, r *registry, secrets map[string]string) string {
	t.Helper()
	input := registry{Products: r.Products, Offers: map[string]approval{}, WebhookSecrets: secrets}
	for key, a := range r.Offers {
		a.URL = ""
		input.Offers[key] = a
	}
	raw, err := json.Marshal(input)
	if err != nil {
		t.Fatal(err)
	}
	path := t.TempDir() + "/registry"
	if err := os.WriteFile(path, raw, 0600); err != nil {
		t.Fatal(err)
	}
	return path
}

func signedEvent(body, product, secret string) *http.Request {
	req := httptest.NewRequest("POST", sandboxEventPrefix+product, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json; charset=utf-8")
	m := hmac.New(sha256.New, []byte(secret))
	m.Write([]byte(body))
	req.Header.Set("X-Signature", hex.EncodeToString(m.Sum(nil)))
	return req
}

func deliverEvent(t *testing.T, h http.Handler, req *http.Request, code int) {
	t.Helper()
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != code || w.Body.Len() != 0 || w.Header().Get("Cache-Control") != "no-store" {
		t.Errorf("unexpected response %d (want %d), length %d", w.Code, code, w.Body.Len())
	}
}

func configureEvents(t *testing.T, f *fixture) string {
	t.Helper()
	path := eventConfig(t, f.s.annual, map[string]string{"51113": testPlanSecret, "22": testPackSecret})
	if err := WithAnnualSandbox(f.s, path, true); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestSandboxEventVerification(t *testing.T) {
	f, _ := sandboxFixture(t)
	valid := func() *http.Request { return signedEvent(planEvent, "51113", testPlanSecret) }
	deliverEvent(t, f.s, valid(), 404)
	for _, m := range []map[string]string{
		{"999": testPlanSecret}, {"51113": "short"}, {"51113": "private-test-token"},
		{"51113": testPlanSecret, "22": testPlanSecret}, {"51113": testPlanSecret + "\n"},
	} {
		if WithAnnualSandbox(f.s, eventConfig(t, f.s.annual, m), true) == nil {
			t.Fatal("accepted invalid webhook configuration")
		}
	}
	path := eventConfig(t, f.s.annual, map[string]string{"51113": testPlanSecret})
	if WithAnnualSandbox(f.s, path, false) == nil {
		t.Fatal("enabled production")
	}
	deliverEvent(t, f.s, valid(), 404)
	configureEvents(t, f)
	r := valid()
	r.Header.Del("X-Signature")
	deliverEvent(t, f.s, r, 401)
	r = valid()
	r.Header.Add("X-Signature", r.Header.Get("X-Signature"))
	deliverEvent(t, f.s, r, 401)
	r = valid()
	r.Header.Set("X-Signature", strings.Repeat("z", 64))
	deliverEvent(t, f.s, r, 401)
	r = signedEvent(planEvent+" ", "51113", testPlanSecret)
	r.Header.Set("X-Signature", valid().Header.Get("X-Signature"))
	deliverEvent(t, f.s, r, 401)
	deliverEvent(t, f.s, signedEvent(planEvent, "51113", testPackSecret), 401)
	deliverEvent(t, f.s, signedEvent(planEvent, "22", testPackSecret), 422)
	deliverEvent(t, f.s, signedEvent(planEvent, "99", testPackSecret), 404)
	r = valid()
	r.Header.Set("Content-Encoding", "gzip")
	deliverEvent(t, f.s, r, 415)
	r = valid()
	r.Header.Set("Origin", "https://example.invalid")
	w := httptest.NewRecorder()
	f.s.ServeHTTP(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatal("browser origin accepted")
	}
	deliverEvent(t, f.s, signedEvent(planEvent+"{}", "51113", testPlanSecret), 400)
	deliverEvent(t, f.s, signedEvent(strings.Repeat(" ", 256<<10)+planEvent, "51113", testPlanSecret), 400)
	for _, body := range []string{
		strings.Replace(planEvent, `"environment":1`, `"environment":0`, 1),
		strings.Replace(planEvent, `"environment":1`, `"other":1`, 1),
		strings.Replace(planEvent, `"objects"`, `"environment":0,"objects"`, 1),
		strings.Replace(planEvent, `"license_id":"101"`, `"license_id":null`, 1),
		strings.Replace(planEvent, `"subscription.cancelled"`, `"cart.completed"`, 1),
		strings.Replace(planEvent, `"57"`, `"0"`, 1),
	} {
		deliverEvent(t, f.s, signedEvent(body, "51113", testPlanSecret), 422)
	}
	for _, change := range [][2]string{{`"id":202`, `"id":999`}, {`"environment":1`, `"environment":0`}, {`"payment":{"plugin_id":22`, `"payment":{"plugin_id":51113`}} {
		deliverEvent(t, f.s, signedEvent(strings.Replace(packEvent, change[0], change[1], 1), "22", testPackSecret), 422)
	}
	var count int
	if err := f.s.db.QueryRow("SELECT count(*) FROM annual_events").Scan(&count); err != nil || count != 0 {
		t.Fatal("invalid notification became a receipt")
	}
	deliverEvent(t, f.s, valid(), 204)
	assertEvent(t, f.s.db, "51113", "57", "unlinked", 0)
	a := f.login(f.owner, "Web")
	data, _ := json.Marshal(a)
	if a.Activated || a.Tier != "free" || len(a.Packs) > 0 || strings.Contains(string(data), testPlanSecret) || strings.Contains(string(data), testPackSecret) {
		t.Fatal("event granted access or disclosed credentials")
	}
}

func assertEvent(t *testing.T, db *sql.DB, product, event, outcome string, until int64) {
	t.Helper()
	var got string
	var expiry int64
	if err := db.QueryRow("SELECT outcome,coalesce(paid_until,0) FROM annual_events WHERE product=? AND event_id=?", product, event).Scan(&got, &expiry); err != nil || got != outcome || expiry != until {
		t.Fatalf("receipt %s/%s: %s, %d, %v", product, event, got, expiry, err)
	}
}

type eventTransport struct {
	sale   *testSale
	outage bool
	reads  atomic.Int32
}

func (p *eventTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	if strings.Contains(r.URL.Path, "/licenses/") {
		p.reads.Add(1)
	}
	if p.outage {
		return nil, errors.New("simulated outage")
	}
	return p.sale.RoundTrip(r)
}

func TestSandboxEventReconciliation(t *testing.T) {
	f, _ := sandboxFixture(t)
	config := configureEvents(t, f)
	p := &eventTransport{sale: &testSale{f: f}}
	f.s.annual.transport = p
	a := f.login(f.owner, "Web")
	f.call("activate", a.Token, `{"offer":"mini","key":"plan-key"}`, 200)
	f.call("activate", a.Token, `{"offer":"pack.The ritual","key":"pack-key"}`, 200)
	sendPlan := func(body string, code int) { deliverEvent(t, f.s, signedEvent(body, "51113", testPlanSecret), code) }
	sendPack := func(body string, code int) { deliverEvent(t, f.s, signedEvent(body, "22", testPackSecret), code) }
	// A subscription cancellation preserves verified paid time.
	until := f.now.AddDate(1, 0, 0).Unix()
	p.reads.Store(0)
	sendPlan(planEvent, 204)
	sendPlan(planEvent, 204)
	sendPlan(strings.Replace(planEvent, "subscription.cancelled", "license.deleted", 1), 409)
	assertEvent(t, f.s.db, "51113", "57", "paid", until)
	if p.reads.Load() != 1 {
		t.Fatal("duplicate repeated the provider request")
	}
	// Same event ID on a different product is independent. A provider
	// outage must not consume the event or return success.
	p.outage = true
	sendPack(packEvent, 503)
	p.outage = false
	p.sale.mode = "refund"
	sendPack(packEvent, 204)
	sendPack(packEvent, 204)
	assertEvent(t, f.s.db, "22", "57", "inactive", 0)
	if st := f.call("me", a.Token, "", 200); st.Tier != "mini" || len(st.Packs) != 0 {
		t.Fatal("refund scope")
	}
	// A delayed payment notification cannot override a refund.
	old := strings.NewReplacer(`"57"`, `"49"`, "payment.refund", "payment.created").Replace(packEvent)
	sendPack(old, 204)
	assertEvent(t, f.s.db, "22", "49", "inactive", 0)
	p.sale.mode = "renew"
	// A delayed reversal triggers a fresh check of the renewed term.
	sendPack(strings.Replace(packEvent, `"57"`, `"50"`, 1), 204)
	assertEvent(t, f.s.db, "22", "50", "paid", until+3600)
	if st := f.call("me", a.Token, "", 200); st.Tier != "mini" || st.Packs["pack.The ritual"].Unix() != until+3600 {
		t.Fatal("independent renewal")
	}
	p.sale.mode = "plan refund"
	sendPlan(strings.NewReplacer(`"57"`, `"61"`, "subscription.cancelled", "payment.created").Replace(planEvent), 204)
	assertEvent(t, f.s.db, "51113", "61", "inactive", 0)
	if st := f.call("me", a.Token, "", 200); st.Tier != "free" || len(st.Packs) != 1 {
		t.Fatal("plan refund affected independent purchase")
	}
	// Recreate the host against the same SQLite database. Replaying an
	// acknowledged event must succeed without any provider connection.
	h, err := New(f.s.db, nil)
	if err != nil {
		t.Fatal(err)
	}
	if err := WithAnnualSandbox(h, config, true); err != nil {
		t.Fatal(err)
	}
	p.outage = true
	h.(*service).annual.transport = p
	deliverEvent(t, h, signedEvent(packEvent, "22", testPackSecret), 204)
	var count int
	if err := f.s.db.QueryRow("SELECT count(*) FROM annual_events").Scan(&count); err != nil || count != 5 {
		t.Fatal("receipt count after restart")
	}
}

// The first refresh finishes with a valid old payment after an event
// has already observed its reversal. Only that licence needs to retry.
type overlapTransport struct {
	sale             *testSale
	started, release chan struct{}
	reads            atomic.Int32
}

func (p *overlapTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	if strings.HasSuffix(r.URL.Path, "/licenses/101.json") {
		p.reads.Add(1)
	}
	if strings.HasSuffix(r.URL.Path, "/subscriptions/6101.json") && p.reads.Load() == 1 {
		close(p.started)
		select {
		case <-p.release:
		case <-r.Context().Done():
			return nil, r.Context().Err()
		}
	}
	if strings.HasSuffix(r.URL.Path, "/payments.json") && p.reads.Load() > 1 {
		return (&testSale{f: p.sale.f, mode: "plan refund"}).RoundTrip(r)
	}
	return p.sale.RoundTrip(r)
}

func TestSandboxEventRacingRefresh(t *testing.T) {
	f, _ := sandboxFixture(t)
	configureEvents(t, f)
	a := f.login(f.owner, "Web")
	sale := &testSale{f: f}
	f.s.annual.transport = sale
	f.call("activate", a.Token, `{"offer":"mini","key":"plan-key"}`, 200)
	f.call("activate", a.Token, `{"offer":"pack.The ritual","key":"pack-key"}`, 200)
	p := &overlapTransport{sale: sale, started: make(chan struct{}), release: make(chan struct{})}
	f.s.annual.transport = p
	done := make(chan status, 1)
	go func() {
		st, err := f.s.plan(t.Context(), a.identity, "", "")
		if err != nil {
			t.Errorf("overlap refresh: %v", err)
		}
		done <- st
	}()
	select {
	case <-p.started:
	case <-time.After(2 * time.Second):
		close(p.release)
		t.Fatal("missing in-flight payment check")
	}
	const copies = 4
	posted := make(chan struct{}, copies)
	for range copies {
		go func() {
			deliverEvent(t, f.s, signedEvent(planEvent, "51113", testPlanSecret), 204)
			posted <- struct{}{}
		}()
	}
	for range copies {
		<-posted
	}
	close(p.release)
	st := <-done
	if p.reads.Load() != 2 || st.Tier != "free" || st.Code != "purchase_retry" || len(st.Packs) != 1 {
		t.Fatal("stale plan, lost independent pack or duplicate provider reads")
	}
	assertEvent(t, f.s.db, "51113", "57", "inactive", 0)
}

func TestSandboxEventRenewalAndRevocation(t *testing.T) {
	f, _ := sandboxFixture(t)
	configureEvents(t, f)
	sale := &testSale{f: f}
	f.s.annual.transport = sale
	a := f.login(f.owner, "Web")
	first := f.call("activate", a.Token, `{"offer":"mini","key":"plan-key"}`, 200)
	f.call("activate", a.Token, `{"offer":"pack.The ritual","key":"pack-key"}`, 200)
	// A new annual payment appears while the customer is signed out. The
	// buyer details and expiration in the callback carry no authority.
	f.now = first.ExpiresAt.Add(time.Hour)
	const renewal = `{"id":"71","type":"license.extended","plugin_id":"51113","objects":{"license":{"id":101,"plugin_id":51113,"environment":1,"expiration":"2099-12-31 00:00:00","secret_key":"fixture-only"}}}`
	deliverEvent(t, f.s, signedEvent(renewal, "51113", testPlanSecret), 204)
	end := f.now.AddDate(1, 0, 0)
	assertEvent(t, f.s.db, "51113", "71", "paid", end.Unix())
	b := f.login(f.owner, "Linux")
	if b.Tier != "mini" || b.ExpiresAt == nil || !b.ExpiresAt.Equal(end) {
		t.Fatal("renewal used event terms")
	}
	sale.mode = "revoked"
	const revoked = `{"id":72,"type":"license.cancelled","plugin_id":22,"objects":{"license":{"id":202,"plugin_id":22,"environment":1}}}`
	deliverEvent(t, f.s, signedEvent(revoked, "22", testPackSecret), 204)
	assertEvent(t, f.s.db, "22", "72", "inactive", 0)
	if st := f.call("me", b.Token, "", 200); st.Tier != "mini" || len(st.Packs) != 0 {
		t.Fatal("revocation scope")
	}
	sale.mode = "plan expiry"
	expired := strings.NewReplacer(`"71"`, `"73"`, "license.extended", "license.expired").Replace(renewal)
	deliverEvent(t, f.s, signedEvent(expired, "51113", testPlanSecret), 204)
	assertEvent(t, f.s.db, "51113", "73", "inactive", 0)
}
