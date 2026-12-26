package publishing

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
	"testing/synctest"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

type linkedInTransport func(*http.Request) (*http.Response, error)

func (f linkedInTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestLinkedInChannel(t *testing.T) {
	t.Setenv("STUDIO_LINKEDIN_AUTHOR", "urn:li:organization:421")
	t.Setenv("STUDIO_LINKEDIN_TOKEN", "test-only")
	t.Setenv("STUDIO_LINKEDIN_VERSION", "")
	p, ok := configured()["linkedin"].(linkedin)
	if !ok || p.version != "202611" || p.Account() != "urn:li:organization:421" {
		t.Fatal("LinkedIn not configured")
	}
	if p.client.CheckRedirect == nil || p.client.CheckRedirect(nil, nil) != http.ErrUseLastResponse {
		t.Fatal("redirects enabled")
	}
	t.Setenv("STUDIO_LINKEDIN_VERSION", "202613")
	if configured()["linkedin"] != nil {
		t.Fatal("invalid version")
	}
	t.Setenv("STUDIO_LINKEDIN_VERSION", "202610")
	t.Setenv("STUDIO_LINKEDIN_AUTHOR", "urn:li:person:abc123")
	if p, ok := configured()["linkedin"].(linkedin); !ok || p.version != "202610" {
		t.Fatal("version override")
	}
	t.Setenv("STUDIO_LINKEDIN_AUTHOR", "urn:li:sponsoredAccount:421")
	if configured()["linkedin"] != nil {
		t.Fatal("unsupported author")
	}
}

func TestLinkedInDelivery(t *testing.T) {
	const company = "urn:li:organization:421"
	const person = "urn:li:person:xyz_7"
	for _, tc := range []struct{ name, author, expected string }{
		{"company", company, core.Published}, {"personal", person, core.Published},
		{"unauthorised", company, core.Failed}, {"badURL", company, core.Failed}, {"wrongOwner", company, core.Failed},
		{"noReceipt", person, core.Unknown}, {"rejected", company, core.Failed}, {"uncertain", person, core.Unknown},
	} {
		t.Run(tc.name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				data, _ := base64.StdEncoding.DecodeString(strings.Split(photo(t, "jpeg"), ",")[1])
				var posts, puts, polls int
				const upload = "https://www.linkedin.com/dms-uploads/ABC/uploaded-image/0?sig=test"
				const urn = "urn:li:image:ABC"
				const receipt = "urn:li:share:17304"
				transport := linkedInTransport(func(r *http.Request) (*http.Response, error) {
					if r.Header.Get("Authorization") != "Bearer mock" {
						t.Fatal("missing token")
					}
					if r.Method != "PUT" && (r.Header.Get("Linkedin-Version") != "202611" || r.Header.Get("X-Restli-Protocol-Version") != "2.0.0") {
						t.Fatal("version headers missing")
					}
					res := &http.Response{StatusCode: 200, Header: make(http.Header), Body: http.NoBody}
					body := func(v string) { res.Body = io.NopCloser(strings.NewReader(v)) }
					defer r.Body.Close()
					switch r.Method + " " + r.URL.String() {
					case "POST https://api.linkedin.com/rest/images?action=initializeUpload":
						var v struct{ InitializeUploadRequest struct{ Owner string } }
						if json.NewDecoder(r.Body).Decode(&v) != nil || v.InitializeUploadRequest.Owner != tc.author {
							t.Fatal("incorrect author")
						}
						if tc.name == "unauthorised" {
							res.StatusCode = 403
							break
						}
						url := upload
						if tc.name == "badURL" {
							url = strings.Replace(url, ".com/", ".com.example.org/", 1)
						}
						body(`{"value":{"image":"` + urn + `","uploadUrl":"` + url + `"}}`)
					case "PUT " + upload:
						puts++
						b, _ := io.ReadAll(r.Body)
						if !bytes.Equal(b, data) || r.Header.Get("Content-Type") != "image/jpeg" {
							t.Fatal("image changed")
						}
						res.StatusCode = 201
					case "GET https://api.linkedin.com/rest/images/urn%3Ali%3Aimage%3AABC":
						polls++
						if tc.author != company {
							t.Fatal("read attempted on member token")
						}
						owner := tc.author
						if tc.name == "wrongOwner" {
							owner = person
						}
						status := "PROCESSING"
						if polls > 1 {
							status = "AVAILABLE"
						}
						body(`{"id":"` + urn + `","owner":"` + owner + `","status":"` + status + `"}`)
					case "POST https://api.linkedin.com/rest/posts":
						posts++
						if puts != 1 || tc.author == company && polls != 2 {
							t.Fatal("image was not ready")
						}
						var v struct {
							Author, Commentary, Visibility, LifecycleState string
							Content                                        struct{ Media struct{ ID, AltText string } }
						}
						if json.NewDecoder(r.Body).Decode(&v) != nil || v.Author != tc.author || v.Commentary != `Hello \@studio \#brand` || v.Visibility != "PUBLIC" || v.LifecycleState != "PUBLISHED" || v.Content.Media.ID != urn || v.Content.Media.AltText != "Un arbre" {
							t.Fatal(v)
						}
						res.StatusCode = 201
						switch tc.name {
						case "noReceipt":
						case "uncertain":
							res.StatusCode = 503
						case "rejected":
							res.StatusCode = 429
						default:
							res.Header.Set("X-RestLi-Id", receipt)
						}
					default:
						t.Fatal("unsafe destination", r.URL)
					}
					return res, nil
				})
				p := linkedin{tc.author, "mock", "202611", &http.Client{Transport: transport}}
				s := core.Snapshot{Channel: "linkedin", Account: tc.author, Auto: true, Caption: "Hello @studio #brand", Alt: "Un arbre"}
				out := p.Publish(t.Context(), s, "image/jpeg", data)
				if out.Status != tc.expected || posts > 1 || (out.Status == core.Published) != (out.Receipt == receipt) {
					t.Fatal(out, posts)
				}
				if (tc.name == "unauthorised" || tc.name == "badURL") && puts != 0 {
					t.Fatal("unapproved upload")
				}
				if tc.name == "wrongOwner" && posts != 0 {
					t.Fatal("wrong author")
				}
			})
		})
	}
}
