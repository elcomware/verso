package accountbridge

import (
	"strings"
	"testing"
)

func TestWorkspaceAllowedActions(t *testing.T) {
	for _, tc := range []struct{ method, path, want string }{
		{"GET", "projects/p/revisions", "project-sync/p/versions"},
		{"GET", "projects/p/revisions/12", "project-sync/p/versions/12"},
		{"GET", "projects/p/assets/audio/-1", "project-sources/p/audio/-1"},
		{"GET", "projects/p/assets/effects-4/0", "project-sources/p/effects-4/0"},
		{"GET", "projects/p/assets/mix/0", "project-sources/p/mix/0"},
		{"PUT", "projects/p/assets/mix/0", "project-sources/p/mix/0"},
		{"GET", "projects/p/assets/pending-effects-4/-1", "project-sources/p/pending-effects-4/-1"},
		{"PUT", "projects/p/assets/pending-voice-3/0", "project-sources/p/pending-voice-3/0"},
		{"GET", "projects/p/assets/pending-voice-3/0", ""},
		{"PUT", "projects/p/assets/mix/1", ""},
		{"GET", "projects/p/assets/audio-5/0", ""},
		{"POST", "jobs/id/withdraw", "deliveries/id/withdraw"},
		{"GET", "jobs/id/comments", "deliveries/id/comments"},
		{"POST", "jobs/id/comments", "deliveries/id/comments"},
		{"POST", "projects/p/resolve", "project-sync/p/resolve"},
		{"PUT", "projects/p/assets/audio/-1", ""},
		{"POST", "projects/p/revisions/12", ""},
		{"GET", "projects/p/revisions/012", ""},
		{"PUT", "projects/p/assets/audio/1/more", ""},
		{"GET", "projects/../billing", ""},
		{"POST", "projects/p/assets/audio/0", ""},
		{"GET", "jobs/id/approve", ""},
		{"DELETE", "jobs/id/media", ""},
		{"GET", "account/policy", ""},
		{"POST", "billing/activate", ""},
	} {
		if got := workspaceOperation(tc.method, strings.Split(tc.path, "/")); got != tc.want {
			t.Errorf("%s %s mapped to %q", tc.method, tc.path, got)
		}
	}
}
