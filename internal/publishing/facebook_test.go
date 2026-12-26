package publishing

import (
	"bytes"
	"encoding/base64"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

func TestFacebookConfiguration(t *testing.T) {
	t.Setenv("STUDIO_FACEBOOK_PAGE_TOKEN", "mock")
	t.Setenv("STUDIO_FACEBOOK_PAGE_ID", "420")
	t.Setenv("STUDIO_FACEBOOK_VERSION", "")
	p, ok := configured()["facebook"].(facebookPage)
	if !ok || p.base != "https://graph.facebook.com/v27.0" || p.Account() != "Page 420" {
		t.Fatal("missing page")
	}
	if p.client.CheckRedirect == nil || p.client.CheckRedirect(nil, nil) != http.ErrUseLastResponse {
		t.Fatal("redirects allowed")
	}
	t.Setenv("STUDIO_FACEBOOK_VERSION", "v26.0")
	if p := configured()["facebook"].(facebookPage); p.base != "https://graph.facebook.com/v26.0" {
		t.Fatal("version ignored")
	}
	t.Setenv("STUDIO_FACEBOOK_VERSION", "v27.0/other")
	if configured()["facebook"] != nil {
		t.Fatal("invalid version accepted")
	}
	t.Setenv("STUDIO_FACEBOOK_VERSION", "")
	for _, id := range []string{"", "0", "me", "123/user"} {
		t.Setenv("STUDIO_FACEBOOK_PAGE_ID", id)
		if configured()["facebook"] != nil {
			t.Fatal("invalid page accepted")
		}
	}
}

type graphTransport func(*http.Request) (*http.Response, error)

func (f graphTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestFacebookPage(t *testing.T) {
	for _, tc := range []struct {
		name, status  string
		reads, writes int
	}{
		{"published", core.Published, 1, 1}, {"manual", core.Failed, 0, 0}, {"accountChanged", core.Failed, 0, 0},
		{"differentPage", core.Failed, 1, 0}, {"profile", core.Failed, 1, 0}, {"revoked", core.Failed, 1, 0},
		{"rejected", core.Failed, 1, 1}, {"ambiguous", core.Unknown, 1, 1},
		{"noReceipt", core.Unknown, 1, 1}, {"otherPageReceipt", core.Unknown, 1, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			img := photo(t, "jpeg")
			data, _ := base64.StdEncoding.DecodeString(strings.Split(img, ",")[1])
			reads, writes := 0, 0
			transport := graphTransport(func(r *http.Request) (*http.Response, error) {
				defer r.Body.Close()
				if r.Header.Get("Authorization") != "Bearer test-secret" || strings.Contains(r.URL.String(), "test-secret") {
					t.Fatal("unsafe authentication")
				}
				res := &http.Response{StatusCode: 200, Header: make(http.Header)}
				text := func(v string) { res.Body = io.NopCloser(strings.NewReader(v)) }
				switch r.Method + " " + r.URL.String() {
				case "GET https://graph.facebook.com/v27.0/me?fields=id,category":
					reads++
					switch tc.name {
					case "differentPage":
						text(`{"id":"58","category":"Studio"}`)
					case "profile":
						text(`{"id":"420"}`)
					case "revoked":
						res.StatusCode = 403
						text("test-secret")
					default:
						text(`{"id":"420","category":"Studio"}`)
					}
				case "POST https://graph.facebook.com/v27.0/420/photos":
					writes++
					if reads != 1 {
						t.Fatal("posting before verification")
					}
					f, h, err := r.FormFile("source")
					if err != nil {
						t.Fatal(err)
					}
					defer f.Close()
					buf, _ := io.ReadAll(f)
					if !bytes.Equal(data, buf) || h.Header.Get("Content-Type") != "image/jpeg" || r.FormValue("caption") != "Joyeuses fêtes" || r.FormValue("alt_text_custom") != "Arbre" || r.FormValue("published") != "true" || r.FormValue("access_token") != "" {
						t.Fatal("inaccurate multipart fields")
					}
					switch tc.name {
					case "rejected":
						res.StatusCode = 429
						text("test-secret")
					case "ambiguous":
						res.StatusCode = 503
						text("test-secret")
					case "noReceipt":
						text(`{"id":"24"}`)
					case "otherPageReceipt":
						text(`{"id":"24","post_id":"58_95"}`)
					default:
						text(`{"id":"24","post_id":"420_95"}`)
					}
				default:
					t.Fatal("unexpected request")
				}
				return res, nil
			})
			p := facebookPage{endpoint{"https://graph.facebook.com/v27.0", "Page 420", "test-secret", &http.Client{Transport: transport}}, "420"}
			s := core.Snapshot{Channel: "facebook", Account: p.Account(), Auto: tc.name != "manual", Caption: "Joyeuses fêtes", Alt: "Arbre"}
			if tc.name == "accountChanged" {
				s.Account = "Page 9"
			}
			got := p.Publish(t.Context(), s, "image/jpeg", data)
			if got.Status != tc.status || reads != tc.reads || writes != tc.writes || strings.Contains(got.Error, "test-secret") || (got.Receipt == "420_95") != (tc.status == core.Published) {
				t.Fatal(got, reads, writes)
			}
		})
	}
}
