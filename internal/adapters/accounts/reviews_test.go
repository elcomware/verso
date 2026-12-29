package accounts

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/jpeg"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func reviewSample(t *testing.T, w int) string {
	t.Helper()
	var b bytes.Buffer
	if err := jpeg.Encode(&b, image.NewGray(image.Rect(0, 0, w, 16)), nil); err != nil {
		t.Fatal(err)
	}
	b.WriteString("unused camera notes")
	return reviewJPEG + base64.StdEncoding.EncodeToString(b.Bytes())
}
func TestScopedReview(t *testing.T) {
	f := setup(t)
	alice := f.login(f.owner, "creator")
	bob := f.login("bob@example.test", "client")
	eve := f.login("eve@example.test", "other")
	call := func(u status, method, path string, v any, want int) []byte {
		t.Helper()
		raw := ""
		switch data := v.(type) {
		case nil:
		case string:
			raw = data
		default:
			b, err := json.Marshal(v)
			if err != nil {
				t.Fatal(err)
			}
			raw = string(b)
		}
		req := httptest.NewRequest(method, "/v1/reviews"+path, strings.NewReader(raw))
		if u.Token != "" {
			req.Header.Set("Authorization", "Bearer "+u.Token)
		}
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, req)
		if w.Code != want || w.Header().Get("Cache-Control") != "no-store" || want == 200 && w.Header().Get("X-Studio-Account") != u.AccountID {
			t.Fatalf("%s %s got %d want %d %.100s", method, path, w.Code, want, w.Body.String())
		}
		return w.Body.Bytes()
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := f.s.db.Exec(sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec("INSERT INTO account_projects VALUES (?,?,?,?)", alice.AccountID, "post", 7, `{"name":"Proposal","pages":[{"id":"a","picture":"never disclose"},{"id":"b"},{"id":"c"}]}`)
	exec("INSERT INTO account_projects VALUES (?,?,?,?)", alice.AccountID, "private", 7, `{"name":"Private","pages":[{"id":"a"},{"id":"b","edition":"account-brand"}]}`)
	input := reviewRequest{Project: "post", Revision: 7, Recipient: "BOB@example.test", Hours: 168, Pages: []reviewOutput{{ID: "c", Preview: reviewSample(t, 720), Original: reviewSample(t, 1024)}, {ID: "a", Preview: reviewSample(t, 220)}}}
	call(alice, "POST", "", input, 403)
	if err := ConfigureAccess(f.s, 3, true); err != nil {
		t.Fatal(err)
	}
	call(status{}, "GET", "", nil, 401)
	call(eve, "POST", "", input, 404)
	call(alice, "POST", "", strings.Repeat(" ", projectsync.ReviewLimit+1), 413)
	call(alice, "POST", "", `{"document":{}}`, 400)
	duplicate, _ := json.Marshal(input)
	call(alice, "POST", "", strings.Replace(string(duplicate), `"recipient":`, `"recipient":"eve@example.test","recipient":`, 1), 400)
	for _, test := range []struct {
		modify func(*reviewRequest)
		code   int
	}{
		{func(in *reviewRequest) { in.Pages = nil }, 400},
		{func(in *reviewRequest) { in.Pages = append(in.Pages, in.Pages[0], in.Pages[1], in.Pages[1]) }, 400},
		{func(in *reviewRequest) { in.Pages[0].ID = "a" }, 400},
		{func(in *reviewRequest) { in.Pages[0].ID = "missing" }, 400},
		{func(in *reviewRequest) { in.Pages[0].Preview = reviewSample(t, 721) }, 400},
		{func(in *reviewRequest) { in.Pages[0].Original = reviewSample(t, 8193) }, 400},
		{func(in *reviewRequest) { in.Pages[0].Preview = reviewJPEG + "QUFB" }, 400},
		{func(in *reviewRequest) { in.Pages[0].Original = "https://example.test/x.jpg" }, 400},
		{func(in *reviewRequest) { in.Project = "private"; in.Pages = in.Pages[1:] }, 403},
		{func(in *reviewRequest) { in.Revision++ }, 409},
		{func(in *reviewRequest) { in.Hours = 169 }, 400},
		{func(in *reviewRequest) { in.Hours = 0 }, 400},
		{func(in *reviewRequest) { in.Recipient = alice.Email }, 400},
		{func(in *reviewRequest) { in.Recipient = "new@example.test" }, 404},
	} {
		q := input
		q.Pages = append([]reviewOutput(nil), input.Pages...)
		test.modify(&q)
		call(alice, "POST", "", q, test.code)
	}
	issue := func() string {
		t.Helper()
		var summary projectsync.ReviewInvitation
		raw := call(alice, "POST", "", input, 200)
		if json.Unmarshal(raw, &summary) != nil || summary.Name != "Proposal" || summary.Owner != alice.Email || summary.Recipient != bob.Email ||
			summary.Project != "post" || summary.Revision != input.Revision || !summary.ExpiresAt.Equal(f.now.Add(7*24*time.Hour)) ||
			len(summary.Pages) != 2 || summary.Pages[0].Number != 1 || summary.Pages[0].Download || summary.Pages[1].Number != 3 || !summary.Pages[1].Download {
			t.Fatalf("wrong summary %.300s", raw)
		}
		for _, actor := range []status{alice, bob} {
			got := call(actor, "GET", "", nil, 200)
			if strings.TrimSpace(string(got)) != "["+strings.TrimSpace(string(raw))+"]" {
				t.Fatal("list discloses extra data")
			}
		}
		return "/" + summary.ID
	}
	empty := func() {
		t.Helper()
		var pages int
		if strings.TrimSpace(string(call(bob, "GET", "", nil, 200))) != "[]" || f.s.db.QueryRow("SELECT count(*) FROM review_pages").Scan(&pages) != nil || pages != 0 {
			t.Fatal("prior invitation still present")
		}
	}
	exec("UPDATE workspace_memberships SET role='reviewer' WHERE account=?", bob.AccountID)
	path := issue()
	call(bob, "GET", path+"/a/preview", nil, 200)
	call(bob, "POST", "", input, 403)
	exec("UPDATE workspace_memberships SET role='reviewer' WHERE account=?", alice.AccountID)
	call(bob, "GET", path+"/a/preview", nil, 404)
	exec("UPDATE workspace_memberships SET role='owner' WHERE account=?", alice.AccountID)
	empty()
	path = issue()
	exec("UPDATE workspace_memberships SET revoked=1 WHERE account=?", bob.AccountID)
	call(bob, "GET", path+"/a/preview", nil, 403)
	call(alice, "POST", "", input, 404)
	exec("UPDATE workspace_memberships SET revoked=0,role='owner' WHERE account=?", bob.AccountID)
	empty()
	path = issue()
	if strings.TrimSpace(string(call(eve, "GET", "", nil, 200))) != "[]" {
		t.Fatal("different recipient")
	}
	call(eve, "GET", path+"/c/preview", nil, 404)
	call(bob, "GET", path+"/b/preview", nil, 404)
	call(bob, "GET", path+"/a/original", nil, 404)
	call(bob, "GET", path+"/c/source", nil, 404)
	for which, width := range map[string]int{"preview": 720, "original": 1024} {
		var v struct{ Image string }
		if err := json.Unmarshal(call(bob, "GET", path+"/c/"+which, nil, 200), &v); err != nil {
			t.Fatal(err)
		}
		pixels, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(v.Image, reviewJPEG))
		if err != nil || bytes.Contains(pixels, []byte("unused camera notes")) {
			t.Fatal("non-image data survived")
		}
		cfg, err := jpeg.DecodeConfig(bytes.NewReader(pixels))
		if err != nil || cfg.Width != width {
			t.Fatal("wrong derivative")
		}
	}
	call(bob, "DELETE", path, nil, 404)
	call(alice, "DELETE", path, nil, 200)
	call(bob, "GET", path+"/c/original", nil, 404)
	empty()
	path = issue()
	f.now = f.now.Add(168 * time.Hour)
	call(bob, "GET", path+"/a/preview", nil, 404)
	empty()
	path = issue()
	exec("UPDATE account_projects SET revision=8 WHERE id='post'")
	call(bob, "GET", path+"/c/original", nil, 404)
	empty()
	input.Revision = 8
	path = issue()
	exec("UPDATE account_projects SET document=NULL WHERE id='post'")
	call(bob, "GET", path+"/c/preview", nil, 404)
	empty()
	exec("UPDATE account_projects SET document=? WHERE id='post'", `{"name":"Proposal","pages":[{"id":"a"},{"id":"b"},{"id":"c"}]}`)
	path = issue()
	policy, _, err := f.s.snapshot(t.Context(), 0)
	if err != nil {
		t.Fatal(err)
	}
	policy.Matrix[plans.Free]["export.jpg"] = 0
	raw, err := json.Marshal(policy)
	if err != nil {
		t.Fatal(err)
	}
	exec("INSERT INTO plan_revisions VALUES(2,'fixture','',0,'[]',?)", string(raw))
	call(alice, "POST", "", input, 403)
	call(bob, "GET", path+"/c/original", nil, 403)
	call(bob, "GET", path+"/c/preview", nil, 200)
	input.Pages[0].Original = ""
	call(alice, "POST", "", input, 200)
	exec("DELETE FROM sessions WHERE account=?", bob.AccountID)
	call(bob, "GET", "", nil, 401)
}
