package syncservice

import "testing"

func TestChannelAuthorizationRequiresManagement(t *testing.T) {
	for _, method := range []string{"GET", "HEAD"} {
		if ResourceAction(method, "channels/authorization/linkedin") != "channels.manage" || ResourceAction(method, "channels") != "jobs.read" {
			t.Fatalf("unexpected %s permissions", method)
		}
	}
	if ResourceAction("POST", "channels/authorization/linkedin") != "" {
		t.Error("client must never be allowed to grant access")
	}
}
