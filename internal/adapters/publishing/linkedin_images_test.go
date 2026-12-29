package publishing

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

type linkedinOffline struct{ linkedInTransport }

func (linkedinOffline) offlineLinkedInImages() {}

func linkedinFrameFixture(t *testing.T, kind, alt string) core.ImageFrame {
	t.Helper()
	buf, err := base64.StdEncoding.DecodeString(strings.Split(photo(t, kind), ",")[1])
	if err != nil {
		t.Fatal(err)
	}
	return core.ImageFrame{Kind: "image/" + kind, Data: buf, Alt: alt}
}

func TestLinkedInSetMedia(t *testing.T) {
	png := linkedinFrameFixture(t, "png", "Cover")
	jpg := linkedinFrameFixture(t, "jpeg", strings.Repeat("a", 4086))
	many := slices.Repeat([]core.ImageFrame{png, jpg}, 10)
	valid, _, err := core.FreezeLinkedInFrames(many)
	if err != nil || len(valid) != 20 || &valid[0].Data[0] == &png.Data[0] {
		t.Fatal("missing immutable copy", err)
	}
	big := core.ImageFrame{Kind: "image/png", Data: make([]byte, core.MaxImage+1)}
	copy(big.Data, png.Data)
	oversized := big
	big.Data = big.Data[:core.MaxImage]
	for name, frames := range map[string][]core.ImageFrame{
		"too few": {png}, "too many": append(many, png),
		"other format":   {png, {Kind: "image/gif", Data: jpg.Data}},
		"mislabeled":     {png, {Kind: "image/png", Data: jpg.Data}},
		"truncated":      {png, {Kind: "image/jpeg", Data: jpg.Data[:len(jpg.Data)-12]}},
		"long alt":       {png, {Kind: jpg.Kind, Data: jpg.Data, Alt: jpg.Alt + "a"}},
		"invalid alt":    {png, {Kind: jpg.Kind, Data: jpg.Data, Alt: "\xff"}},
		"alt bytes":      {png, {Kind: jpg.Kind, Data: jpg.Data, Alt: strings.Repeat("👋", 2001)}},
		"aggregate size": {big, big, big, big, png},
		"file size":      {png, oversized},
	} {
		if _, _, err := core.FreezeLinkedInFrames(frames); err != core.ErrMedia {
			t.Errorf("accepted %s", name)
		}
	}
}

func TestLinkedInSetScheduled(t *testing.T) {
	const author = "urn:li:organization:421"
	const receipt = "urn:li:share:45123"
	const upload = "https://www.linkedin.com/dms-uploads/"
	ids := []string{"urn:li:image:COVER", "urn:li:image:MAP", "urn:li:image:END"}
	for _, scenario := range []string{"success", "missing receipt", "wrong owner", "duplicate image", "stuck processing", "lost permission", "approval withdrawn", "no read scope", "no transport", "no set review", "single worker", "missing frame", "reordered", "changed alt", "changed revision", "mime limit", "byte limit", "invalid upload", "partial failure"} {
		t.Run(scenario, func(t *testing.T) {
			ctx := t.Context()
			q, db, job, _ := reviewFixture(t, true)
			now := q.Now()
			q.Now = func() time.Time { return now }
			job.Channel, job.Account, job.Caption = "linkedin", author, "Open day #studio"
			job.ScheduledAt = now.Add(1 * time.Hour)
			g := fixtureGrant(job.Channel, author)
			if scenario != "no read scope" {
				g.Permissions = append(g.Permissions, "r_organization_social")
			}
			q.Grants = func(string, string) core.Grant { return g }
			frames := []core.ImageFrame{linkedinFrameFixture(t, "png", job.Alt), linkedinFrameFixture(t, "jpeg", "Map"), linkedinFrameFixture(t, "png", "Closing time")}
			proof := core.LinkedInSetProof(core.LinkedInClaim(job), job.Caption, job.Alt, frames)
			if scenario != "no set review" {
				job.Images, job.ImageSetProof = frames, proof
			}
			p := &linkedinSet{queue: &q, author: author, assets: publishingdb.New(db)}
			q.Providers = map[string]core.Publisher{job.Channel: p}
			var calls, registrations, puts, polls, posts, checks int
			var mismatch string
			transport := linkedInTransport(func(r *http.Request) (*http.Response, error) {
				calls++
				defer r.Body.Close()
				res := &http.Response{StatusCode: 200, Header: make(http.Header), Body: http.NoBody}
				body := func(v any) {
					b, err := json.Marshal(v)
					if err != nil {
						t.Fatal(err)
					}
					res.Body = io.NopCloser(bytes.NewReader(b))
				}
				switch {
				case r.Method == "POST" && r.URL.String() == linkedinAPI+"images?action=initializeUpload":
					var v struct{ InitializeUploadRequest struct{ Owner string } }
					if json.NewDecoder(r.Body).Decode(&v) != nil || v.InitializeUploadRequest.Owner != author || registrations != puts {
						t.Fatal("bad registration")
					}
					id, target := ids[registrations], upload+fmt.Sprint(registrations)
					if registrations == 1 && scenario == "duplicate image" {
						id = ids[0]
					}
					if registrations == 1 && scenario == "invalid upload" {
						target = "https://invalid.example/upload"
					}
					body(map[string]any{"value": map[string]string{"image": id, "uploadUrl": target}})
					registrations++
				case r.Method == "PUT" && r.URL.String() == upload+fmt.Sprint(puts):
					b, _ := io.ReadAll(r.Body)
					if !bytes.Equal(b, frames[puts].Data) || r.Header.Get("Content-Type") != frames[puts].Kind {
						t.Fatal("upload bytes or MIME changed")
					}
					puts++
					if scenario == "partial failure" && puts == 2 {
						res.StatusCode = 503
					}
				case r.Method == "GET" && puts > 0 && r.URL.String() == linkedinAPI+"images/"+url.QueryEscape(ids[puts-1]):
					polls++
					owner, status := author, "AVAILABLE"
					if polls == 1 || scenario == "stuck processing" {
						status = "PROCESSING"
					}
					if scenario == "wrong owner" && puts == 2 {
						owner = "urn:li:organization:999"
					}
					if scenario == "lost permission" && puts == 1 {
						g.Approved = false
					}
					if scenario == "approval withdrawn" && puts == 3 {
						if _, err := db.Exec("UPDATE delivery_approvals SET invalidated=1 WHERE delivery=?", job.ID); err != nil {
							t.Fatal(err)
						}
					}
					body(map[string]string{"id": ids[puts-1], "owner": owner, "status": status})
				case r.Method == "POST" && r.URL.String() == linkedinAPI+"posts":
					posts++
					var v struct {
						Author, Commentary, Visibility, LifecycleState string
						Content                                        struct {
							MultiImage struct {
								Images []struct{ ID, AltText string }
							}
						}
					}
					if json.NewDecoder(r.Body).Decode(&v) != nil || v.Author != author || v.Commentary != commentary(job.Caption) || v.Visibility != "PUBLIC" || v.LifecycleState != "PUBLISHED" || len(v.Content.MultiImage.Images) != 3 || puts != 3 || polls != 4 || posts != 1 {
						t.Fatal("incorrect or repeated post", v)
					}
					for i, ref := range v.Content.MultiImage.Images {
						if ref.ID != ids[i] || ref.AltText != frames[i].Alt {
							t.Fatal("wrong order or alt", ref)
						}
					}
					var record string
					var a linkedinSetAttempt
					if err := db.QueryRow("SELECT media FROM delivery_attempts WHERE id=?", job.ID).Scan(&record); err != nil || json.Unmarshal([]byte(record), &a) != nil || a.Proof != proof || !slices.Equal(a.IDs, ids) {
						t.Fatal("attempt not recorded before post", err)
					}
					res.StatusCode = 201
					if scenario != "missing receipt" {
						res.Header.Set("X-RestLi-Id", receipt)
					}
				case r.Method == "GET" && r.URL.String() == linkedinAPI+"posts/"+url.QueryEscape(receipt):
					checks++
					refs := []map[string]string{{"id": ids[0]}, {"id": ids[1], "altText": frames[1].Alt}, {"id": ids[2]}}
					result := map[string]any{"author": author, "id": receipt, "visibility": "PUBLIC", "lifecycleState": "PUBLISHED", "createdAt": now.UnixMilli(), "commentary": commentary(job.Caption)}
					switch mismatch {
					case "order":
						refs[1], refs[2] = refs[2], refs[1]
					case "missing":
						refs = refs[:2]
					case "extra":
						refs = append(refs, refs[1])
					case "alt":
						refs[1]["altText"] = "Unreviewed"
					case "author":
						result["author"] = "urn:li:organization:999"
					case "caption":
						result["commentary"] = "Different"
					case "edited":
						result["lifecycleStateInfo"] = map[string]any{"isEditedByAuthor": true}
					case "time":
						result["createdAt"] = now.Add(time.Hour).UnixMilli()
					}
					result["content"] = map[string]any{"multiImage": map[string]any{"images": refs}}
					body(result)
				default:
					t.Fatal("unexpected fixture request", r.URL)
				}
				return res, nil
			})
			if scenario != "no transport" {
				p.fixture = linkedinOffline{transport}
			}
			if _, err := q.Schedule(ctx, job); err != nil {
				t.Fatal(err)
			}
			proposal := reviewedItem(t, q, core.Awaiting).Approval
			if proposal.ImageSetProof != job.ImageSetProof {
				t.Fatal("approval excluded frame proof")
			}
			if _, err := q.Approve(ctx, job.ID, proposal.Fingerprint, "Ada", true); err != nil {
				t.Fatal(err)
			}
			var path string
			if err := db.QueryRow("SELECT file FROM pragma_database_list WHERE name='main'").Scan(&path); err != nil || path == "" {
				t.Fatal(err)
			}
			restart := func() {
				t.Helper()
				if err := db.Close(); err != nil {
					t.Fatal(err)
				}
				db = database(t, path)
				q.Store = publishingdb.New(db)
				p = &linkedinSet{queue: &q, author: author, assets: publishingdb.New(db), fixture: p.fixture}
				q.Providers[job.Channel] = p
			}
			mutate := func(query string) {
				t.Helper()
				if _, err := db.Exec(query); err != nil {
					t.Fatal(err)
				}
			}
			restart()
			dispatch := func() {
				t.Helper()
				if err := q.Dispatch(ctx, job.Channel); err != nil {
					t.Fatal(err)
				}
			}
			now = job.ScheduledAt.Add(-time.Millisecond)
			dispatch()
			if calls != 0 {
				t.Fatal("early dispatch")
			}
			switch scenario {
			case "mime limit":
				g.MediaTypes = []string{"image/png"}
			case "byte limit":
				g.MaxBytes = len(frames[0].Data)
			case "single worker":
				q.Providers[job.Channel] = linkedin{author: author, client: &http.Client{Transport: transport}}
			case "missing frame":
				mutate("DELETE FROM linkedin_trial_images WHERE slot=1")
			case "reordered":
				mutate("UPDATE linkedin_trial_images SET slot=9 WHERE slot=1; UPDATE linkedin_trial_images SET slot=1 WHERE slot=2; UPDATE linkedin_trial_images SET slot=2 WHERE slot=9")
			case "changed alt":
				mutate("UPDATE linkedin_trial_images SET alt='Changed' WHERE slot=1")
			case "changed revision":
				mutate("UPDATE projects SET revision=8 WHERE id='source'")
			}
			now = job.ScheduledAt
			dispatch()
			dispatch()
			switch scenario {
			case "changed revision":
				reviewedItem(t, q, core.Held)
				if calls != 0 {
					t.Fatal("changed project contacted provider")
				}
			case "success":
				restart()
				dispatch()
				if row := reviewedItem(t, q, core.Published); row.Receipt != receipt || posts != 1 {
					t.Fatal(row, posts)
				}
			case "missing receipt":
				reviewedItem(t, q, core.Unknown)
				restart()
				dispatch()
				mutate("UPDATE linkedin_trial_images SET alt='Changed' WHERE slot=1")
				if out, err := q.Reconcile(ctx, job.ID, author, receipt, true); err != nil || out.Status != core.Unknown || checks != 0 {
					t.Fatal("unreviewed evidence", out, err)
				}
				mutate("UPDATE linkedin_trial_images SET alt='Map' WHERE slot=1")
				for _, mismatch = range []string{"order", "missing", "extra", "alt", "author", "caption", "edited", "time", ""} {
					out, err := q.Reconcile(ctx, job.ID, author, receipt, true)
					if err != nil || (out.Status == core.Published) != (mismatch == "") {
						t.Fatal(mismatch, out, err)
					}
					dispatch()
				}
				if row := reviewedItem(t, q, core.Published); row.Receipt != receipt || checks != 9 || posts != 1 {
					t.Fatal(row, checks, posts)
				}
			default:
				reviewedItem(t, q, core.Failed)
				if posts != 0 {
					t.Fatal("post despite failed check")
				}
				switch scenario {
				case "lost permission", "stuck processing", "duplicate image", "invalid upload":
					if puts != 1 {
						t.Fatal(puts)
					}
				case "wrong owner", "partial failure":
					if puts != 2 {
						t.Fatal(puts)
					}
				case "approval withdrawn":
					if puts != 3 {
						t.Fatal(puts)
					}
				default:
					if calls != 0 {
						t.Fatal("contact despite failed preflight", calls)
					}
				}
			}
		})
	}
}

func TestLinkedInSetApprovalIsAtomic(t *testing.T) {
	ctx := t.Context()
	q, db, job, _ := reviewFixture(t, true)
	job.Channel, job.Account = "linkedin", "urn:li:organization:421"
	job.ScheduledAt = q.Now().Add(time.Hour)
	job.Images = []core.ImageFrame{linkedinFrameFixture(t, "png", job.Alt), linkedinFrameFixture(t, "jpeg", "Courtyard")}
	job.ImageSetProof = core.LinkedInSetProof(core.LinkedInClaim(job), job.Caption, job.Alt, job.Images)
	q.Providers = map[string]core.Publisher{job.Channel: &linkedinSet{author: job.Account, assets: publishingdb.New(db), queue: &q}}
	reject := func(v core.Snapshot) {
		t.Helper()
		if _, err := q.Schedule(ctx, v); err != core.ErrApproval {
			t.Fatalf("unreviewed job: %v", err)
		}
		rows, err := q.Store.List(ctx)
		if err != nil || len(rows) != 0 {
			t.Fatalf("partially saved job: %v %v", rows, err)
		}
	}
	v := job
	v.Review = nil
	reject(v)
	v = job
	v.ImageSetProof = ""
	reject(v)
	v = job
	v.Images = nil
	reject(v)
	v = job
	v.Image = photo(t, "jpeg")
	reject(v)
	v = job
	v.Images = slices.Clone(job.Images)
	v.Images[1].Alt = "Another place"
	reject(v)
	v = job
	v.ScheduledAt = v.ScheduledAt.Add(time.Hour)
	reject(v)
	// Removing the image-set proof cannot convert the approved job to a single-image post.
	if _, err := q.Schedule(ctx, job); err != nil {
		t.Fatal(err)
	}
	withSet := reviewedItem(t, q, core.Awaiting).Approval
	if _, err := db.Exec("UPDATE delivery_approvals SET body=json_remove(body,'$.imageSetProof') WHERE delivery=?", job.ID); err != nil {
		t.Fatal(err)
	}
	cover := reviewedItem(t, q, core.Awaiting).Approval
	if cover.ImageSetProof != "" || cover.Fingerprint != withSet.Fingerprint {
		t.Fatal("bad test setup")
	}
	if _, err := q.Approve(ctx, job.ID, cover.Fingerprint, "Lou", true); err != nil {
		t.Fatal(err)
	}
	if _, err := q.Store.Claim(ctx, job.Channel, job.ScheduledAt); err != core.ErrMissing {
		t.Fatal("removed proof did not block claim", err)
	}
	reviewedItem(t, q, core.Held)
}
