package accounts

import (
	"encoding/json"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

func TestAccountMessages(t *testing.T) {
	for code, pair := range messages {
		if strings.TrimSpace(pair["en"]) == "" || strings.TrimSpace(pair["fr"]) == "" {
			t.Errorf("missing translation for %s", code)
		}
	}
	for header, want := range map[string]language{
		"": "en", "pt, fr-TG, en-US;q=0.8": "fr", "fr;q=0,en": "en", "fr;q=0.3, en;q=0.5": "en",
		"FR-ca": "fr", "fr;q=bogus": "en", "de, en;q=0.1,fr;q=0.5": "fr",
	} {
		if got := accountLanguage(header); got != want {
			t.Errorf("locale %q = %q, want %q", header, got, want)
		}
	}
}

func TestAccountFailureAndGoogleCallbackLanguage(t *testing.T) {
	m := newGoogle(t)
	for _, lang := range []language{"fr", "en"} {
		request := func(url string) *httptest.ResponseRecorder {
			r := httptest.NewRequest("GET", url, nil)
			r.Header.Set("Accept-Language", string(lang))
			w := httptest.NewRecorder()
			m.s.ServeHTTP(w, r)
			if w.Header().Get("Content-Language") != string(lang) || w.Header().Get("Vary") != "Accept-Language" {
				t.Fatal("wrong response language")
			}
			return w
		}
		w := request("/v1/me")
		var result status
		if w.Code != 401 || json.Unmarshal(w.Body.Bytes(), &result) != nil || result.Code != "session_expired" || result.Error != lang.text("session_expired") {
			t.Fatal("wrong error or translation")
		}
		w = request(gTestCallback)
		if w.Code != 400 || !strings.Contains(w.Body.String(), lang.text("callback_failed")) {
			t.Fatal("wrong callback failure")
		}
		id, state := m.start("login", "")
		w = request(gTestCallback + "?state=" + state + "&code=fixture-code")
		match := regexp.MustCompile(`<code>([0-9]{8})</code>`).FindStringSubmatch(w.Body.String())
		if w.Code != 200 || len(match) != 2 || !strings.Contains(w.Body.String(), `lang="`+string(lang)+`"`) || !strings.Contains(w.Body.String(), lang.text("callback_login")) || !strings.Contains(w.Body.String(), lang.text("callback_enter")) {
			t.Fatal("incorrect Google completion page")
		}
		m.finish("", id, match[1], 200)
	}
}

func TestFrenchWarningPreservesGoogleSession(t *testing.T) {
	f := setup(t)
	web := f.login(f.owner, "Web")
	f.call("activate", web.Token, `{"key":"test-purchase"}`, 200)
	f.outage = true
	r := httptest.NewRequest("POST", "/v1/google/finish", strings.NewReader(f.googleProof(f.owner, "Phone")))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("Accept-Language", "fr-FR")
	w := httptest.NewRecorder()
	f.s.ServeHTTP(w, r)
	var result status
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &result) != nil || result.Code != "subscription_retry" || result.Error != messages[result.Code]["fr"] || result.Tier != "free" || len(result.Token) != 64 || result.AccountID != web.AccountID {
		t.Fatal("expected a French subscription warning on the signed-in account")
	}
	f.outage = false
	if restored := f.call("me", result.Token, "", 200); restored.Tier != "pro" || restored.Error != "" || restored.Code != "" {
		t.Fatal("subscription recovery failed")
	}
}
