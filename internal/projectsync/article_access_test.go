package projectsync

import "testing"

func TestArticleActions(t *testing.T) {
	owner := Membership("test", "owner", true)
	editor := Membership("test", "editor", true)
	reviewer := Membership("test", "reviewer", true)
	brand := Membership("test", "brand-manager", true)
	offline := Offline("test", "editor")
	if !offline.Allows("articles.write") || !editor.Allows("articles.write") {
		t.Fatal("draft editing is unavailable")
	}
	for _, tc := range []struct{ method, resource, want string }{
		{"GET", "articles", "projects.read"},
		{"GET", "articles/due", "projects.read"},
		{"GET", "articles/abc", "projects.read"},
		{"PUT", "articles/abc", "articles.write"},
		{"POST", "articles/abc/submit", "jobs.write"},
		{"POST", "articles/abc/reopen", "jobs.write"},
		{"POST", "articles/abc/approve", "jobs.approve"},
		{"POST", "articles/abc/cancel", "jobs.cancel"},
		{"POST", "articles/abc/confirm", "jobs.publish"},
		{"GET", "articles/abc/wordpress", "jobs.publish"},
		{"GET", "articles/abc/ghost", "jobs.publish"},
		{"DELETE", "articles/abc", "projects.delete"},
		{"POST", "articles//submit", ""},
		{"POST", "articles/abc/send", ""},
		{"POST", "articles/abc/wordpress", ""},
		{"GET", "articles/abc/approve", ""},
		{"PUT", "articles/due", ""},
	} {
		got := ResourceAction(tc.method, tc.resource)
		if got != tc.want || reviewer.Allows(got) {
			t.Fatalf("%s %s gave %q", tc.method, tc.resource, got)
		}
		if got != "" && !owner.Allows(got) {
			t.Fatal("owner lacks", got)
		}
		if brand.Allows(got) && got != "projects.read" || editor.Allows(got) && (got == "jobs.approve" || got == "projects.delete") || offline.Allows(got) && (got == "jobs.write" || got == "jobs.publish") {
			t.Fatalf("unexpected grant for %s", got)
		}
	}
}
