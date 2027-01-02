package publishing

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/project"
	core "github.com/elcomware/verso/internal/domain/publishing"
)

// REV-006: use only two explicit test RoundTrippers. The optional private
// files are the actual local app's authored project and PNG, never Git data.
func TestReviewedTransportBoundary(t *testing.T) {
	var authored project.Project
	var document, artwork []byte
	projectPath, pngPath := os.Getenv("STUDIO_REVIEW_CAMPAIGN_PROJECT"), os.Getenv("STUDIO_REVIEW_CAMPAIGN_PNG")
	if projectPath != "" || pngPath != "" {
		var err error
		if document, err = os.ReadFile(projectPath); err != nil {
			t.Fatal(err)
		}
		if err = json.Unmarshal(document, &authored); err != nil || authored.Validate() != nil || len(authored.Pages) != 1 || authored.Revision < 1 {
			t.Fatalf("actual local project invalid: %v", err)
		}
		if artwork, err = os.ReadFile(pngPath); err != nil {
			t.Fatal(err)
		}
	}
	var fingerprint string
	var results []core.Delivery
	for _, code := range []int{200, 422} {
		t.Run(fmt.Sprint(code), func(t *testing.T) {
			q, db, job, _ := reviewFixture(t, true)
			ctx := t.Context()
			job.Caption = "Families are welcome on 12 June at 15:00."
			job.Alt = "Kora School invitation"
			if len(document) > 0 {
				if _, err := db.Exec("UPDATE projects SET id=?,name=?,revision=?,document=? WHERE id='source'", authored.ID, authored.Name, authored.Revision, document); err != nil {
					t.Fatal(err)
				}
				job.Project = authored.Name
				job.Caption = authored.Pages[0].EN.Caption
				job.Review = &core.ApprovalSource{ProjectID: authored.ID, PageID: authored.Pages[0].ID, Revision: authored.Revision, Audience: "public"}
				job.Image = "data:image/png;base64," + base64.StdEncoding.EncodeToString(artwork)
			}
			raw, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(job.Image, "data:image/png;base64,"))
			if err != nil {
				t.Fatal(err)
			}
			now := q.Now()
			q.Now = func() time.Time { return now }
			job.ScheduledAt = now.Add(time.Hour)
			job.Channel = "mastodon"
			job.Account = "@studio@local.test"
			calls, posts := 0, 0
			client := &http.Client{Transport: linkedInTransport(func(r *http.Request) (*http.Response, error) {
				calls++
				if r.URL.Host != "local.test" || !now.Equal(job.ScheduledAt) {
					t.Fatal("unexpected request outside fixture")
				}
				switch r.URL.Path {
				case "/api/v1/accounts/verify_credentials":
					return fixtureResponse(200, `{"id":"52","username":"studio"}`, ""), nil
				case "/api/v2/media":
					f, h, err := r.FormFile("file")
					if err != nil {
						t.Fatal(err)
					}
					defer f.Close()
					b, _ := io.ReadAll(f)
					if !bytes.Equal(raw, b) || h.Header.Get("Content-Type") != "image/png" || r.FormValue("description") != job.Alt {
						t.Fatal("not exact approved output")
					}
					return fixtureResponse(200, `{"id":"17","url":"https://local.test/media/17"}`, ""), nil
				case "/api/v1/statuses":
					posts++
					if r.FormValue("status") != job.Caption || r.FormValue("media_ids[]") != "17" || r.Header.Get("Idempotency-Key") != job.ID {
						t.Fatal("not exact approved request")
					}
					if code == 200 {
						return fixtureResponse(200, `{"id":"23"}`, ""), nil
					}
					return fixtureResponse(code, `{"error":"untrusted provider response"}`, ""), nil
				}
				t.Fatal("unexpected transport request", r.URL.Path)
				return nil, nil
			})}
			q.Providers = map[string]core.Publisher{"mastodon": mastodon{endpoint{"https://local.test", job.Account, "synthetic", client}}}
			if _, err := q.Schedule(ctx, job); err != nil {
				t.Fatal(err)
			}
			approval := reviewedItem(t, q, core.Awaiting).Approval
			if fingerprint == "" {
				fingerprint = approval.Fingerprint
			} else if approval.Fingerprint != fingerprint {
				t.Fatal("different frozen release")
			}
			if err := q.Dispatch(ctx, job.Channel); err != nil || calls != 0 {
				t.Fatal("transport before review", err)
			}
			if _, err := q.Approve(ctx, job.ID, fingerprint, "Local test reviewer", true); err != nil {
				t.Fatal(err)
			}
			now = job.ScheduledAt
			if err := q.Store.Advance(ctx, now); err != nil {
				t.Fatal(err)
			}
			if err := q.Dispatch(ctx, job.Channel); err != nil {
				t.Fatal(err)
			}
			wanted := core.Failed
			if code == 200 {
				wanted = core.Published
			}
			row := reviewedItem(t, q, wanted)
			if row.Approval.ApprovalSource != *job.Review || row.Approval.Fingerprint != fingerprint || row.Approval.InvalidatedAt != nil || row.Caption != job.Caption || posts != 1 || calls != 3 {
				t.Fatalf("changed approval or actual calls: %+v", row)
			}
			if code == 200 {
				if row.Receipt != "23" || row.Error != "" {
					t.Fatal("missing synthetic receipt")
				}
			} else if row.Receipt != "" || !strings.Contains(row.Error, "HTTP 422") || strings.Contains(row.Error, "untrusted provider response") {
				t.Fatal("unconfirmed rejection handling")
			}
			if _, err := q.Store.ForReplacement(ctx, job.ID); !errors.Is(err, core.ErrConflict) {
				t.Fatal("reviewed approval must not be replayed", err)
			}
			var still []byte
			if len(document) > 0 {
				if err := db.QueryRow("SELECT document FROM projects WHERE id=?", authored.ID).Scan(&still); err != nil || !bytes.Equal(still, document) {
					t.Fatal("source altered", err)
				}
			}
			if err := q.Dispatch(ctx, job.Channel); err != nil || posts != 1 {
				t.Fatal("automatic duplicate", err)
			}
			t.Logf("reviewed source=%s page=%s revision=%d image SHA256=%x fingerprint=%s outcome=%s receipt=%q calls=%d posts=%d", job.Review.ProjectID, job.Review.PageID, job.Review.Revision, sha256.Sum256(raw), fingerprint, row.Status, row.Receipt, calls, posts)
			results = append(results, row)
		})
	}
	if output := os.Getenv("STUDIO_REVIEW_CAMPAIGN_RESULT"); output != "" {
		raw, err := json.MarshalIndent(results, "", "  ")
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(output, raw, 0600); err != nil {
			t.Fatal(err)
		}
	}
}
